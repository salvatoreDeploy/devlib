import { z } from "zod";

// Integração com o registry do npm (CLAUDE.md: integrações externas só em
// apps/api/src/providers — rotas e services nunca chamam o npm direto).
// Consulta só o manifesto da versão `latest` (o documento completo do pacote
// traz todas as versões e passa de MBs em pacotes grandes) e devolve os
// metadados já normalizados pro que o banco guarda.

export const NPM_REGISTRY_URL = "https://registry.npmjs.org";
export const NPM_TIMEOUT_MS = 5000;
// resultados por busca (autopreenchimento no cadastro de biblioteca)
export const NPM_SEARCH_SIZE = 8;
// teto de peers guardados por pacote (o manifesto vem de fora)
export const NPM_MAX_PEER_DEPENDENCIES = 50;

export type NpmPeerDependency = {
  packageName: string;
  versionRange: string;
  optional: boolean;
};

export type NpmPackageInfo = {
  name: string;
  latestVersion: string;
  // mensagem de deprecated do npm; null = não depreciado
  deprecated: string | null;
  description: string | null;
  license: string | null;
  homepageUrl: string | null;
  repositoryUrl: string | null;
  // peers da versão latest (sugestões de pacotes complementares); [] sem peers
  peerDependencies: NpmPeerDependency[];
};

export type NpmSearchResult = {
  name: string;
  version: string;
  description: string | null;
};

export class InvalidNpmPackageNameError extends Error {
  constructor(name: string) {
    super(`"${name}" não é um nome de pacote npm válido`);
    this.name = "InvalidNpmPackageNameError";
  }
}

export class NpmPackageNotFoundError extends Error {
  constructor(name: string) {
    super(`Pacote "${name}" não encontrado no npm`);
    this.name = "NpmPackageNotFoundError";
  }
}

export class NpmRegistryUnavailableError extends Error {
  constructor() {
    super("Não foi possível consultar o npm agora. Tente de novo.");
    this.name = "NpmRegistryUnavailableError";
  }
}

// regras do npm (validate-package-name), no essencial: 1–214 caracteres,
// minúsculas, sem começar com "." ou "_", só caracteres seguros de URL,
// escopo opcional "@escopo/nome"
const NAME_PART = "[a-z0-9~-][a-z0-9._~-]*";
const PACKAGE_NAME = new RegExp(`^(@${NAME_PART}/)?${NAME_PART}$`);

export function isValidNpmPackageName(name: string): boolean {
  return name.length > 0 && name.length <= 214 && PACKAGE_NAME.test(name);
}

// manifesto vem de fora: valida o mínimo que usamos e ignora o resto
const manifestSchema = z.object({
  name: z.string().min(1),
  version: z.string().min(1),
  deprecated: z.union([z.string(), z.boolean()]).optional(),
  description: z.unknown().optional(),
  license: z.unknown().optional(),
  homepage: z.unknown().optional(),
  repository: z.unknown().optional(),
  peerDependencies: z.unknown().optional(),
  peerDependenciesMeta: z.unknown().optional(),
});

// resposta de /-/v1/search: só `objects` é exigido; cada item é validado à
// parte pra um resultado malformado não derrubar a busca inteira
const searchResponseSchema = z.object({ objects: z.array(z.unknown()) });
const searchItemSchema = z.object({
  package: z.object({
    name: z.string().min(1),
    version: z.string().min(1),
    description: z.unknown().optional(),
  }),
});

function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// só links http(s) entram no banco (nunca javascript:, file:, etc.)
function httpUrl(value: string | null): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}

function normalizeHomepage(value: unknown): string | null {
  return httpUrl(nonEmptyString(value));
}

function normalizeLicense(value: unknown): string | null {
  if (typeof value === "string") {
    return nonEmptyString(value);
  }
  // formatos antigos: { type } e [{ type }, ...]
  const first = Array.isArray(value) ? value[0] : value;
  if (first && typeof first === "object" && "type" in first) {
    return nonEmptyString((first as { type: unknown }).type);
  }
  return null;
}

const SHORTHAND_HOSTS: Record<string, string> = {
  github: "github.com",
  gitlab: "gitlab.com",
  bitbucket: "bitbucket.org",
};

// repository do package.json publicado → link https navegável
function normalizeRepository(value: unknown): string | null {
  const raw =
    typeof value === "string"
      ? nonEmptyString(value)
      : value && typeof value === "object" && "url" in value
        ? nonEmptyString((value as { url: unknown }).url)
        : null;
  if (!raw) {
    return null;
  }

  // "github:user/repo", "gitlab:group/project"
  const shorthand = raw.match(/^(github|gitlab|bitbucket):(.+)$/);
  if (shorthand) {
    return httpUrl(`https://${SHORTHAND_HOSTS[shorthand[1]]}/${shorthand[2]}`);
  }
  // "user/repo" sem host = GitHub
  if (/^[\w.-]+\/[\w.-]+$/.test(raw)) {
    return httpUrl(`https://github.com/${raw}`);
  }

  let url = raw.replace(/^git\+/, "");
  // "git@github.com:user/repo.git" (formato scp)
  url = url.replace(/^git@([^:/]+):/, "https://$1/");
  // "ssh://git@github.com/user/repo.git", "git://github.com/user/repo.git"
  url = url.replace(/^(ssh|git):\/\/(git@)?/, "https://");
  url = url.replace(/\.git$/, "");
  return httpUrl(url);
}

function normalizeDeprecated(value: string | boolean | undefined) {
  if (typeof value === "string") {
    return nonEmptyString(value);
  }
  return value === true ? "Pacote marcado como depreciado no npm." : null;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

// peerDependencies { nome: faixa } + peerDependenciesMeta { nome: { optional } }
// → lista na ordem do manifesto. Item malformado é descartado sem derrubar o
// vínculo; peer listado só no meta é ignorado (o npm não o trata como peer)
function normalizePeerDependencies(
  peers: unknown,
  meta: unknown,
): NpmPeerDependency[] {
  if (!isPlainObject(peers)) {
    return [];
  }
  const metaByName = isPlainObject(meta) ? meta : {};

  const result: NpmPeerDependency[] = [];
  for (const [packageName, versionRange] of Object.entries(peers)) {
    if (result.length >= NPM_MAX_PEER_DEPENDENCIES) {
      break;
    }
    if (typeof versionRange !== "string" || !isValidNpmPackageName(packageName)) {
      continue;
    }
    const entryMeta = metaByName[packageName];
    result.push({
      packageName,
      versionRange,
      optional: isPlainObject(entryMeta) && entryMeta.optional === true,
    });
  }
  return result;
}

type NpmProviderOptions = {
  fetch?: typeof fetch;
  registryUrl?: string;
  timeoutMs?: number;
};

export type NpmProvider = ReturnType<typeof createNpmProvider>;

export function createNpmProvider({
  fetch: fetchImpl = globalThis.fetch,
  registryUrl = NPM_REGISTRY_URL,
  timeoutMs = NPM_TIMEOUT_MS,
}: NpmProviderOptions = {}) {
  // GET com timeout; rede/abort → NpmRegistryUnavailableError
  async function request(url: string): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let response: Response;
    try {
      response = await fetchImpl(url, {
        signal: controller.signal,
        headers: { accept: "application/json" },
      });
    } catch {
      // rede, DNS ou timeout (abort)
      throw new NpmRegistryUnavailableError();
    } finally {
      clearTimeout(timer);
    }
    return response;
  }

  async function readJson(response: Response): Promise<unknown> {
    try {
      return await response.json();
    } catch {
      throw new NpmRegistryUnavailableError();
    }
  }

  async function getPackage(name: string): Promise<NpmPackageInfo> {
    if (!isValidNpmPackageName(name)) {
      throw new InvalidNpmPackageNameError(name);
    }

    // "@types/node" → "@types%2Fnode" (o registry espera o "/" codificado)
    const response = await request(
      `${registryUrl}/${name.replace("/", "%2F")}/latest`,
    );

    if (response.status === 404) {
      throw new NpmPackageNotFoundError(name);
    }
    if (!response.ok) {
      throw new NpmRegistryUnavailableError();
    }

    const parsed = manifestSchema.safeParse(await readJson(response));
    if (!parsed.success) {
      throw new NpmRegistryUnavailableError();
    }
    const manifest = parsed.data;

    return {
      name: manifest.name,
      latestVersion: manifest.version,
      deprecated: normalizeDeprecated(manifest.deprecated),
      description: nonEmptyString(manifest.description),
      license: normalizeLicense(manifest.license),
      homepageUrl: normalizeHomepage(manifest.homepage),
      repositoryUrl: normalizeRepository(manifest.repository),
      peerDependencies: normalizePeerDependencies(
        manifest.peerDependencies,
        manifest.peerDependenciesMeta,
      ),
    };
  }

  async function searchPackages(query: string): Promise<NpmSearchResult[]> {
    const params = new URLSearchParams({
      text: query,
      size: String(NPM_SEARCH_SIZE),
    });
    const response = await request(`${registryUrl}/-/v1/search?${params}`);
    if (!response.ok) {
      throw new NpmRegistryUnavailableError();
    }

    const parsed = searchResponseSchema.safeParse(await readJson(response));
    if (!parsed.success) {
      throw new NpmRegistryUnavailableError();
    }

    const results: NpmSearchResult[] = [];
    for (const item of parsed.data.objects) {
      const valid = searchItemSchema.safeParse(item);
      if (valid.success) {
        const { name, version, description } = valid.data.package;
        results.push({
          name,
          version,
          description: nonEmptyString(description),
        });
      }
    }
    return results.slice(0, NPM_SEARCH_SIZE);
  }

  return { getPackage, searchPackages, registryUrl, timeoutMs };
}
