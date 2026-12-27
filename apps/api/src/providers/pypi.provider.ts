import { z } from "zod";
import {
  httpUrl,
  InvalidPackageNameError,
  nonEmptyString,
  PackageNotFoundError,
  RegistryUnavailableError,
  type PackageInfo,
} from "./package-registry";

// Integração com o PyPI (CLAUDE.md: integrações externas só em
// apps/api/src/providers). A API JSON só consulta por nome exato — não há
// busca por termo — e devolve os metadados da versão mais recente em `info`.

export const PYPI_REGISTRY_URL = "https://pypi.org";
export const PYPI_TIMEOUT_MS = 5000;
// alguns projetos põem o texto inteiro da licença em `license`
const MAX_LICENSE_LENGTH = 100;

export class InvalidPypiPackageNameError extends InvalidPackageNameError {
  constructor(name: string) {
    super(`"${name}" não é um nome de pacote PyPI válido`);
    this.name = "InvalidPypiPackageNameError";
  }
}

export class PypiPackageNotFoundError extends PackageNotFoundError {
  constructor(name: string) {
    super(`Pacote "${name}" não encontrado no PyPI`);
    this.name = "PypiPackageNotFoundError";
  }
}

export class PypiRegistryUnavailableError extends RegistryUnavailableError {
  constructor() {
    super("Não foi possível consultar o PyPI agora. Tente de novo.");
    this.name = "PypiRegistryUnavailableError";
  }
}

// PEP 508: letras, números, ".", "_" e "-", começando e terminando com letra
// ou número. 214 é o teto da rota (o mesmo do npm)
const PACKAGE_NAME = /^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/i;

export function isValidPypiPackageName(name: string): boolean {
  return name.length <= 214 && PACKAGE_NAME.test(name);
}

// PEP 503: "Flask_SQLAlchemy", "flask.sqlalchemy" e "flask-sqlalchemy" são o
// mesmo pacote — o vínculo grava sempre esta forma
export function normalizePypiPackageName(name: string): string {
  return name.replace(/[-_.]+/g, "-").toLowerCase();
}

// resposta vem de fora: valida o mínimo que usamos e ignora o resto
const responseSchema = z.object({
  info: z.object({
    version: z.string().min(1),
    summary: z.unknown().optional(),
    license: z.unknown().optional(),
    license_expression: z.unknown().optional(),
    home_page: z.unknown().optional(),
    project_urls: z.unknown().optional(),
    classifiers: z.unknown().optional(),
  }),
});

type PypiInfo = z.infer<typeof responseSchema>["info"];

function classifiersOf(info: PypiInfo): string[] {
  return Array.isArray(info.classifiers)
    ? info.classifiers.filter((item) => typeof item === "string")
    : [];
}

function normalizeLicense(info: PypiInfo): string | null {
  const expression = nonEmptyString(info.license_expression);
  if (expression) {
    return expression;
  }

  const license = nonEmptyString(info.license);
  if (
    license &&
    license.length <= MAX_LICENSE_LENGTH &&
    !license.includes("\n")
  ) {
    return license;
  }

  // "License :: OSI Approved :: MIT License" → "MIT License"
  for (const classifier of classifiersOf(info)) {
    const [group, ...rest] = classifier.split(" :: ");
    const name = rest.at(-1);
    if (group === "License" && name && name !== "OSI Approved") {
      return name;
    }
  }
  return null;
}

// o PyPI não tem "deprecated": o mais próximo é o autor marcar como inativo
function normalizeDeprecated(info: PypiInfo): string | null {
  return classifiersOf(info).includes("Development Status :: 7 - Inactive")
    ? "Projeto marcado como inativo no PyPI."
    : null;
}

const REPOSITORY_LABELS = [
  "source",
  "source code",
  "repository",
  "code",
  "github",
];
const REPOSITORY_HOSTS = ["github.com", "gitlab.com", "bitbucket.org"];

function normalizeLinks(
  info: PypiInfo,
): Pick<PackageInfo, "homepageUrl" | "repositoryUrl"> {
  // rótulos são livres: compara sem diferenciar maiúsculas
  const byLabel = new Map<string, string>();
  if (info.project_urls && typeof info.project_urls === "object") {
    for (const [label, value] of Object.entries(info.project_urls)) {
      const url = httpUrl(nonEmptyString(value));
      if (url) {
        byLabel.set(label.trim().toLowerCase(), url);
      }
    }
  }

  const homepage =
    byLabel.get("homepage") ?? httpUrl(nonEmptyString(info.home_page));
  const repository = REPOSITORY_LABELS.map((label) => byLabel.get(label)).find(
    Boolean,
  );
  const homepageIsRepository =
    homepage && REPOSITORY_HOSTS.includes(new URL(homepage).hostname);

  return {
    // a tela mostra este link como "documentação"
    homepageUrl: byLabel.get("documentation") ?? homepage,
    repositoryUrl: repository ?? (homepageIsRepository ? homepage : null),
  };
}

type PypiProviderOptions = {
  fetch?: typeof fetch;
  registryUrl?: string;
  timeoutMs?: number;
};

export function createPypiProvider({
  fetch: fetchImpl = globalThis.fetch,
  registryUrl = PYPI_REGISTRY_URL,
  timeoutMs = PYPI_TIMEOUT_MS,
}: PypiProviderOptions = {}) {
  async function getPackage(name: string): Promise<PackageInfo> {
    if (!isValidPypiPackageName(name)) {
      throw new InvalidPypiPackageNameError(name);
    }
    const packageName = normalizePypiPackageName(name);

    // o tempo cobre também o corpo, que lista todas as versões e pode ser
    // grande
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let status: number;
    let body: unknown;
    try {
      const response = await fetchImpl(
        `${registryUrl}/pypi/${packageName}/json`,
        {
          signal: controller.signal,
          headers: { accept: "application/json" },
        },
      );
      status = response.status;
      body = response.ok ? await response.json() : null;
    } catch {
      // rede, DNS, timeout (abort) ou corpo que não é JSON
      throw new PypiRegistryUnavailableError();
    } finally {
      clearTimeout(timer);
    }

    if (status === 404) {
      throw new PypiPackageNotFoundError(name);
    }
    const parsed = responseSchema.safeParse(body);
    if (!parsed.success) {
      throw new PypiRegistryUnavailableError();
    }
    const { info } = parsed.data;

    return {
      name: packageName,
      latestVersion: info.version,
      deprecated: normalizeDeprecated(info),
      description: nonEmptyString(info.summary),
      license: normalizeLicense(info),
      ...normalizeLinks(info),
      peerDependencies: [],
    };
  }

  return { getPackage };
}
