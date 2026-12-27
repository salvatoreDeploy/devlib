import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { LibraryPackageRepository } from "../services/library-package.service";
import {
  InvalidNpmPackageNameError,
  NpmPackageNotFoundError,
  NpmRegistryUnavailableError,
  type NpmPackageInfo,
} from "../providers/npm.provider";
import {
  InvalidPypiPackageNameError,
  PypiPackageNotFoundError,
  PypiRegistryUnavailableError,
} from "../providers/pypi.provider";
import type { AuthConfig } from "../config/env";

const fakeAuthConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

function authHeader() {
  const token = signAccessToken(
    { sub: "user-1", email: "ana@example.com" },
    fakeAuthConfig.jwtSecret,
    fakeAuthConfig.accessExpiresIn,
  );
  return `Bearer ${token}`;
}

const date = new Date("2026-12-01T00:00:00Z");

const unlinked = {
  ecosystem: null,
  packageName: null,
  latestVersion: null,
  deprecated: null,
  packageDescription: null,
  license: null,
  homepageUrl: null,
  repositoryUrl: null,
  packageCheckedAt: null,
  peerDependencies: null,
};

const library = {
  id: "library-1",
  name: "tailwind css",
  categoryId: null,
  notes: null,
  createdAt: date,
  updatedAt: date,
  ...unlinked,
};

const linked = {
  ...library,
  ecosystem: "npm",
  packageName: "tailwindcss",
  latestVersion: "4.1.0",
  license: "MIT",
  packageCheckedAt: date,
};

const info: NpmPackageInfo = {
  name: "tailwindcss",
  latestVersion: "4.1.0",
  deprecated: null,
  description: null,
  license: "MIT",
  homepageUrl: null,
  repositoryUrl: null,
  peerDependencies: [],
};

function fakeRepository(
  overrides: Partial<LibraryPackageRepository> = {},
): LibraryPackageRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(library),
    findLibraryByPackage: vi.fn().mockResolvedValue(undefined),
    updateLibraryPackage: vi
      .fn()
      .mockImplementation(async (_id, data) => ({ ...library, ...data })),
    unlinkLibraryPackage: vi
      .fn()
      .mockImplementation(async () => ({ ...library, ...unlinked })),
    listLibraryCompanionPackages: vi.fn().mockResolvedValue([
      {
        id: "companion-1",
        libraryId: "library-1",
        packageName: "postcss",
        dev: false,
        position: 0,
        createdAt: date,
      },
    ]),
    ...overrides,
  };
}

function send(
  method: "PUT" | "POST" | "DELETE",
  url: string,
  {
    repository = fakeRepository(),
    getPackage = vi.fn().mockResolvedValue(info),
    getPypiPackage = vi.fn(),
    payload,
    headers = { authorization: authHeader() },
  }: {
    repository?: LibraryPackageRepository;
    getPackage?: ReturnType<typeof vi.fn>;
    getPypiPackage?: ReturnType<typeof vi.fn>;
    payload?: Record<string, unknown>;
    headers?: Record<string, string>;
  } = {},
) {
  const app = buildServer({
    libraryPackageRepository: repository,
    npmProvider: { getPackage },
    pypiProvider: { getPackage: getPypiPackage },
    authConfig: fakeAuthConfig,
  });
  return app.inject({ method, url, headers, payload });
}

describe("PUT /libraries/:id/package", () => {
  it("a resposta traz os pacotes complementares (mesmo schema do detalhe)", async () => {
    const response = await send("PUT", "/libraries/library-1/package", {
      payload: { ecosystem: "npm", packageName: "tailwindcss" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().companionPackages).toEqual([
      { packageName: "postcss", dev: false },
    ]);
  });

  it("vincula ao pacote npm e responde 200 com o bloco package", async () => {
    const getPackage = vi.fn().mockResolvedValue(info);

    const response = await send("PUT", "/libraries/library-1/package", {
      getPackage,
      payload: { ecosystem: "npm", packageName: " tailwindcss " },
    });

    expect(response.statusCode).toBe(200);
    expect(getPackage).toHaveBeenCalledWith("tailwindcss");
    expect(response.json()).toMatchObject({
      id: "library-1",
      name: "tailwind css",
      package: {
        ecosystem: "npm",
        name: "tailwindcss",
        latestVersion: "4.1.0",
        license: "MIT",
      },
    });
    expect(response.json()).not.toHaveProperty("packageName");
  });

  it.each([
    ["sem body", undefined],
    ["ecosystem desconhecido", { ecosystem: "maven", packageName: "x" }],
    ["packageName vazio", { ecosystem: "npm", packageName: "  " }],
    [
      "packageName acima de 214",
      { ecosystem: "npm", packageName: "a".repeat(215) },
    ],
  ])("400 com %s", async (_case, payload) => {
    const getPackage = vi.fn();

    const response = await send("PUT", "/libraries/library-1/package", {
      getPackage,
      payload,
    });

    expect(response.statusCode).toBe(400);
    expect(getPackage).not.toHaveBeenCalled();
  });

  it("vincula ao PyPI e responde 200 com ecosystem pypi, sem consultar o npm", async () => {
    const getPackage = vi.fn();
    const getPypiPackage = vi
      .fn()
      .mockResolvedValue({ ...info, name: "django", latestVersion: "6.1.4" });

    const response = await send("PUT", "/libraries/library-1/package", {
      getPackage,
      getPypiPackage,
      payload: { ecosystem: "pypi", packageName: "Django" },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().package).toMatchObject({
      ecosystem: "pypi",
      name: "django",
      latestVersion: "6.1.4",
    });
    expect(getPackage).not.toHaveBeenCalled();
  });

  it.each([
    [400, new InvalidPypiPackageNameError("x y")],
    [404, new PypiPackageNotFoundError("nao-existe")],
    [502, new PypiRegistryUnavailableError()],
  ])("erro do PyPI responde %i com a mensagem dele", async (status, error) => {
    const response = await send("PUT", "/libraries/library-1/package", {
      getPypiPackage: vi.fn().mockRejectedValue(error),
      payload: { ecosystem: "pypi", packageName: "qualquer" },
    });

    expect(response.statusCode).toBe(status);
    expect(response.json()).toEqual({ error: error.message });
  });

  it("400 quando o nome não é válido pro npm", async () => {
    const response = await send("PUT", "/libraries/library-1/package", {
      getPackage: vi
        .fn()
        .mockRejectedValue(new InvalidNpmPackageNameError("Tailwind CSS")),
      payload: { ecosystem: "npm", packageName: "Tailwind CSS" },
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatch(/não é um nome de pacote npm válido/);
  });

  it("404 quando o pacote não existe no npm", async () => {
    const response = await send("PUT", "/libraries/library-1/package", {
      getPackage: vi
        .fn()
        .mockRejectedValue(new NpmPackageNotFoundError("nao-existe")),
      payload: { ecosystem: "npm", packageName: "nao-existe" },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json().error).toMatch(/não encontrado no npm/);
  });

  it("404 quando a biblioteca não existe", async () => {
    const response = await send("PUT", "/libraries/x/package", {
      repository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue(undefined),
      }),
      payload: { ecosystem: "npm", packageName: "tailwindcss" },
    });

    expect(response.statusCode).toBe(404);
  });

  it("409 quando o pacote já está vinculado a outra biblioteca", async () => {
    const response = await send("PUT", "/libraries/library-1/package", {
      repository: fakeRepository({
        findLibraryByPackage: vi.fn().mockResolvedValue({
          ...linked,
          id: "library-2",
          name: "tailwindcss",
        }),
      }),
      payload: { ecosystem: "npm", packageName: "tailwindcss" },
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatch(
      /já está vinculado à biblioteca "tailwindcss"/,
    );
  });

  it("502 quando o npm está indisponível", async () => {
    const response = await send("PUT", "/libraries/library-1/package", {
      getPackage: vi.fn().mockRejectedValue(new NpmRegistryUnavailableError()),
      payload: { ecosystem: "npm", packageName: "tailwindcss" },
    });

    expect(response.statusCode).toBe(502);
    expect(response.json().error).toMatch(/consultar o npm/);
  });

  it("401 sem token", async () => {
    const response = await send("PUT", "/libraries/library-1/package", {
      payload: { ecosystem: "npm", packageName: "tailwindcss" },
      headers: {},
    });

    expect(response.statusCode).toBe(401);
  });
});
