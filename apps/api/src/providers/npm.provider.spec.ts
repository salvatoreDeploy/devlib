import { describe, expect, it, vi } from "vitest";
import {
  createNpmProvider,
  InvalidNpmPackageNameError,
  NpmPackageNotFoundError,
  NpmRegistryUnavailableError,
} from "./npm.provider";

function jsonResponse(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

const reactManifest = {
  name: "react",
  version: "19.0.0",
  description: "React is a JavaScript library for building user interfaces.",
  license: "MIT",
  homepage: "https://react.dev/",
  repository: {
    type: "git",
    url: "git+https://github.com/facebook/react.git",
    directory: "packages/react",
  },
  // campos que o provider ignora
  dependencies: {},
  dist: { tarball: "https://registry.npmjs.org/react/-/react-19.0.0.tgz" },
};

function providerWith(fetchImpl: typeof fetch, timeoutMs?: number) {
  const fetchMock = vi.fn(fetchImpl);
  const provider = createNpmProvider({
    fetch: fetchMock as unknown as typeof fetch,
    registryUrl: "https://registry.test",
    ...(timeoutMs !== undefined && { timeoutMs }),
  });
  return { provider, fetchMock };
}

describe("npm provider — getPackage", () => {
  it("consulta o manifesto da versão latest e devolve os metadados normalizados", async () => {
    const { provider, fetchMock } = providerWith(async () =>
      jsonResponse(reactManifest),
    );

    const result = await provider.getPackage("react");

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://registry.test/react/latest",
    );
    expect(result).toEqual({
      name: "react",
      latestVersion: "19.0.0",
      deprecated: null,
      description:
        "React is a JavaScript library for building user interfaces.",
      license: "MIT",
      homepageUrl: "https://react.dev/",
      repositoryUrl: "https://github.com/facebook/react",
    });
  });

  it("pacote com escopo vai codificado na URL (@types/node → @types%2Fnode)", async () => {
    const { provider, fetchMock } = providerWith(async () =>
      jsonResponse({ name: "@types/node", version: "22.10.0" }),
    );

    await provider.getPackage("@types/node");

    expect(fetchMock.mock.calls[0][0]).toBe(
      "https://registry.test/@types%2Fnode/latest",
    );
  });

  it("campos ausentes viram null", async () => {
    const { provider } = providerWith(async () =>
      jsonResponse({ name: "tiny", version: "1.0.0" }),
    );

    expect(await provider.getPackage("tiny")).toEqual({
      name: "tiny",
      latestVersion: "1.0.0",
      deprecated: null,
      description: null,
      license: null,
      homepageUrl: null,
      repositoryUrl: null,
    });
  });

  it("deprecated vem com a mensagem do npm", async () => {
    const { provider } = providerWith(async () =>
      jsonResponse({
        name: "request",
        version: "2.88.2",
        deprecated:
          "request has been deprecated, see https://github.com/request/request/issues/3142",
      }),
    );

    expect((await provider.getPackage("request")).deprecated).toBe(
      "request has been deprecated, see https://github.com/request/request/issues/3142",
    );
  });

  it.each([
    ["texto", "Apache-2.0", "Apache-2.0"],
    ["formato antigo { type }", { type: "BSD-3-Clause" }, "BSD-3-Clause"],
    [
      "lista antiga (pega a primeira)",
      [{ type: "MIT" }, { type: "GPL-2.0" }],
      "MIT",
    ],
  ])("license em %s", async (_case, license, expected) => {
    const { provider } = providerWith(async () =>
      jsonResponse({ name: "x", version: "1.0.0", license }),
    );

    expect((await provider.getPackage("x")).license).toBe(expected);
  });

  it.each([
    [
      "objeto git+https com .git",
      { type: "git", url: "git+https://github.com/vercel/next.js.git" },
      "https://github.com/vercel/next.js",
    ],
    [
      "texto git://",
      "git://github.com/expressjs/express.git",
      "https://github.com/expressjs/express",
    ],
    [
      "git+ssh",
      "git+ssh://git@github.com/colinhacks/zod.git",
      "https://github.com/colinhacks/zod",
    ],
    [
      "abreviação github:",
      "github:drizzle-team/drizzle-orm",
      "https://github.com/drizzle-team/drizzle-orm",
    ],
    [
      "abreviação user/repo",
      "fastify/fastify",
      "https://github.com/fastify/fastify",
    ],
    ["gitlab:", "gitlab:group/project", "https://gitlab.com/group/project"],
    ["https já limpo", "https://github.com/a/b", "https://github.com/a/b"],
  ])(
    "repository %s → link https navegável",
    async (_case, repository, expected) => {
      const { provider } = providerWith(async () =>
        jsonResponse({ name: "x", version: "1.0.0", repository }),
      );

      expect((await provider.getPackage("x")).repositoryUrl).toBe(expected);
    },
  );

  it("repository que não vira link http(s) fica null (nunca grava lixo)", async () => {
    const { provider } = providerWith(async () =>
      jsonResponse({
        name: "x",
        version: "1.0.0",
        repository: "file:../local",
      }),
    );

    expect((await provider.getPackage("x")).repositoryUrl).toBeNull();
  });

  it("homepage que não é http(s) fica null", async () => {
    const { provider } = providerWith(async () =>
      jsonResponse({
        name: "x",
        version: "1.0.0",
        homepage: "javascript:alert(1)",
      }),
    );

    expect((await provider.getPackage("x")).homepageUrl).toBeNull();
  });

  describe("erros", () => {
    it("404 do registry vira NpmPackageNotFoundError", async () => {
      const { provider } = providerWith(async () =>
        jsonResponse({ error: "Not found" }, 404),
      );

      await expect(
        provider.getPackage("nao-existe-xyz"),
      ).rejects.toBeInstanceOf(NpmPackageNotFoundError);
    });

    it("outro status (ex: 503) vira NpmRegistryUnavailableError", async () => {
      const { provider } = providerWith(async () =>
        jsonResponse({ error: "down" }, 503),
      );

      await expect(provider.getPackage("react")).rejects.toBeInstanceOf(
        NpmRegistryUnavailableError,
      );
    });

    it("erro de rede vira NpmRegistryUnavailableError", async () => {
      const { provider } = providerWith(async () => {
        throw new TypeError("fetch failed");
      });

      await expect(provider.getPackage("react")).rejects.toBeInstanceOf(
        NpmRegistryUnavailableError,
      );
    });

    it("resposta fora do formato (sem version) vira NpmRegistryUnavailableError", async () => {
      const { provider } = providerWith(async () =>
        jsonResponse({ name: "react" }),
      );

      await expect(provider.getPackage("react")).rejects.toBeInstanceOf(
        NpmRegistryUnavailableError,
      );
    });

    it("timeout aborta a requisição e vira NpmRegistryUnavailableError", async () => {
      const { provider, fetchMock } = providerWith(
        (_url, init) =>
          new Promise((_resolve, reject) => {
            init?.signal?.addEventListener("abort", () =>
              reject(new DOMException("aborted", "AbortError")),
            );
          }),
        20,
      );

      await expect(provider.getPackage("react")).rejects.toBeInstanceOf(
        NpmRegistryUnavailableError,
      );
      expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    });

    it.each([
      ["vazio", ""],
      ["com espaço", "tailwind css"],
      ["maiúsculas", "React"],
      ["acima de 214 caracteres", "a".repeat(215)],
      ["começando com ponto", ".hidden"],
      ["path traversal", "../etc/passwd"],
      ["escopo malformado", "@types/"],
    ])(
      "nome inválido (%s) vira InvalidNpmPackageNameError sem requisição",
      async (_case, name) => {
        const { provider, fetchMock } = providerWith(async () =>
          jsonResponse(reactManifest),
        );

        await expect(provider.getPackage(name)).rejects.toBeInstanceOf(
          InvalidNpmPackageNameError,
        );
        expect(fetchMock).not.toHaveBeenCalled();
      },
    );
  });

  it("usa o registry oficial e 5s de timeout por padrão", () => {
    const provider = createNpmProvider();

    expect(provider.registryUrl).toBe("https://registry.npmjs.org");
    expect(provider.timeoutMs).toBe(5000);
  });
});
