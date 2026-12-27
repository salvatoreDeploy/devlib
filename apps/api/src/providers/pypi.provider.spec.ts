import { describe, expect, it, vi } from "vitest";
import {
  createPypiProvider,
  InvalidPypiPackageNameError,
  isValidPypiPackageName,
  normalizePypiPackageName,
  PypiPackageNotFoundError,
  PypiRegistryUnavailableError,
} from "./pypi.provider";
import {
  InvalidPackageNameError,
  PackageNotFoundError,
  RegistryUnavailableError,
} from "./package-registry";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

// recorte da resposta real de pypi.org/pypi/django/json
const djangoInfo = {
  name: "Django",
  version: "6.1.4",
  summary: "A high-level Python web framework.",
  license: null,
  license_expression: "BSD-3-Clause",
  home_page: null,
  project_urls: {
    Documentation: "https://docs.djangoproject.com/",
    Homepage: "https://www.djangoproject.com/",
    Source: "https://github.com/django/django",
    Tracker: "https://code.djangoproject.com/",
  },
  classifiers: ["Development Status :: 5 - Production/Stable"],
};

function providerWith(fetchImpl: typeof fetch, timeoutMs?: number) {
  const fetchMock = vi.fn(fetchImpl);
  const provider = createPypiProvider({
    fetch: fetchMock as unknown as typeof fetch,
    registryUrl: "https://pypi.test",
    ...(timeoutMs !== undefined && { timeoutMs }),
  });
  return { provider, fetchMock };
}

// metadados do pacote com os campos de `info` trocados
async function packageWith(changes: Record<string, unknown>) {
  const { provider } = providerWith(async () =>
    // `releases` e `urls` vêm na resposta real e são ignorados
    jsonResponse({ info: { ...djangoInfo, ...changes }, releases: {}, urls: [] }),
  );
  return provider.getPackage("django");
}

describe("nome de pacote PyPI", () => {
  it.each([
    ["Django", "django"],
    ["Flask_SQLAlchemy", "flask-sqlalchemy"],
    ["zope.interface", "zope-interface"],
    ["a-_.b", "a-b"],
  ])("normaliza %s → %s (PEP 503)", (name, normalized) => {
    expect(normalizePypiPackageName(name)).toBe(normalized);
  });

  it.each(["requests", "Flask_SQLAlchemy", "zope.interface", "a", "3to2"])(
    "%s é válido",
    (name) => expect(isValidPypiPackageName(name)).toBe(true),
  );

  it.each([
    "",
    "-requests",
    "requests-",
    "@types/node",
    "../django",
    "requests==2.0",
    "a b",
    "a".repeat(215),
  ])("'%s' é inválido", (name) =>
    expect(isValidPypiPackageName(name)).toBe(false),
  );
});

describe("pypi provider — getPackage", () => {
  it("consulta o JSON do pacote pelo nome normalizado e devolve os metadados", async () => {
    const { provider, fetchMock } = providerWith(async () =>
      jsonResponse({ info: djangoInfo }),
    );

    const result = await provider.getPackage("Django");

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://pypi.test/pypi/django/json",
    );
    expect(result).toEqual({
      name: "django",
      latestVersion: "6.1.4",
      deprecated: null,
      description: "A high-level Python web framework.",
      license: "BSD-3-Clause",
      homepageUrl: "https://docs.djangoproject.com/",
      repositoryUrl: "https://github.com/django/django",
      peerDependencies: [],
    });
  });

  it("nome inválido não vai à rede", async () => {
    const { provider, fetchMock } = providerWith(async () => jsonResponse({}));

    const error = await provider.getPackage("../django").catch((e) => e);

    expect(error).toBeInstanceOf(InvalidPypiPackageNameError);
    expect(error).toBeInstanceOf(InvalidPackageNameError);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("404 vira PypiPackageNotFoundError citando o PyPI", async () => {
    const { provider } = providerWith(async () =>
      jsonResponse({ message: "Not Found" }, 404),
    );

    const error = await provider.getPackage("nao-existe").catch((e) => e);

    expect(error).toBeInstanceOf(PypiPackageNotFoundError);
    expect(error).toBeInstanceOf(PackageNotFoundError);
    expect(error.message).toBe('Pacote "nao-existe" não encontrado no PyPI');
  });

  it.each<[string, () => Promise<Response>]>([
    ["erro 5xx", async () => jsonResponse({}, 503)],
    [
      "falha de rede",
      async () => {
        throw new TypeError("fetch failed");
      },
    ],
    ["corpo que não é JSON", async () => new Response("<html>")],
    ["JSON sem info.version", async () => jsonResponse({ info: { name: "x" } })],
  ])("%s vira PypiRegistryUnavailableError", async (_case, fetchImpl) => {
    const { provider } = providerWith(fetchImpl as typeof fetch);

    const error = await provider.getPackage("django").catch((e) => e);

    expect(error).toBeInstanceOf(PypiRegistryUnavailableError);
    expect(error).toBeInstanceOf(RegistryUnavailableError);
    expect(error.message).toMatch(/PyPI/);
  });

  it("estourar o tempo aborta a consulta e vira indisponível", async () => {
    const { provider } = providerWith(
      ((_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener("abort", () =>
            reject(new DOMException("aborted", "AbortError")),
          );
        })) as unknown as typeof fetch,
      10,
    );

    await expect(provider.getPackage("django")).rejects.toBeInstanceOf(
      PypiRegistryUnavailableError,
    );
  });

  describe("licença", () => {
    it.each([
      ["license_expression primeiro", {}, "BSD-3-Clause"],
      [
        "license curta",
        { license_expression: null, license: "Apache 2.0" },
        "Apache 2.0",
      ],
      [
        "texto inteiro da licença é ignorado: usa o classificador",
        {
          license_expression: null,
          license: "MIT License\n\nPermission is hereby granted...",
          classifiers: ["License :: OSI Approved :: MIT License"],
        },
        "MIT License",
      ],
      [
        "license vazia: usa o classificador",
        {
          license_expression: null,
          license: "",
          classifiers: ["License :: OSI Approved :: BSD License"],
        },
        "BSD License",
      ],
      [
        "classificador genérico não diz a licença",
        { license_expression: null, classifiers: ["License :: OSI Approved"] },
        null,
      ],
      ["sem nada", { license_expression: null, classifiers: null }, null],
    ])("%s", async (_case, changes, license) => {
      expect((await packageWith(changes)).license).toBe(license);
    });
  });

  describe("depreciado", () => {
    it("classificador Inactive vira depreciado", async () => {
      const result = await packageWith({
        classifiers: ["Development Status :: 7 - Inactive"],
      });

      expect(result.deprecated).toBe("Projeto marcado como inativo no PyPI.");
    });

    it("sem o classificador, não", async () => {
      expect((await packageWith({ classifiers: [] })).deprecated).toBeNull();
    });
  });

  describe("links", () => {
    it.each([
      [
        "sem documentação, usa a homepage",
        { project_urls: { Homepage: "https://site.test/" } },
        "https://site.test/",
        null,
      ],
      [
        "sem project_urls, usa home_page",
        { project_urls: null, home_page: "https://antigo.test/" },
        "https://antigo.test/",
        null,
      ],
      [
        "rótulos variam em maiúsculas e nome (Source Code, documentation)",
        {
          project_urls: {
            documentation: "https://docs.test/",
            "Source Code": "https://github.com/a/b/",
          },
        },
        "https://docs.test/",
        "https://github.com/a/b/",
      ],
      [
        "homepage no GitHub serve de repositório",
        { project_urls: { Homepage: "https://github.com/a/b" } },
        "https://github.com/a/b",
        "https://github.com/a/b",
      ],
      [
        "link que não é http(s) é descartado",
        {
          project_urls: {
            Documentation: "javascript:alert(1)",
            Source: "file:///etc/passwd",
          },
        },
        null,
        null,
      ],
      ["sem links", { project_urls: null, home_page: "" }, null, null],
    ])("%s", async (_case, changes, homepageUrl, repositoryUrl) => {
      expect(await packageWith(changes)).toMatchObject({
        homepageUrl,
        repositoryUrl,
      });
    });
  });
});
