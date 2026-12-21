import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { LibraryPackageRepository } from "../services/library-package.service";
import {
  NpmPackageNotFoundError,
  NpmRegistryUnavailableError,
  type NpmPackageInfo,
} from "../providers/npm.provider";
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
    payload,
    headers = { authorization: authHeader() },
  }: {
    repository?: LibraryPackageRepository;
    getPackage?: ReturnType<typeof vi.fn>;
    payload?: Record<string, unknown>;
    headers?: Record<string, string>;
  } = {},
) {
  const app = buildServer({
    libraryPackageRepository: repository,
    npmProvider: { getPackage },
    authConfig: fakeAuthConfig,
  });
  return app.inject({ method, url, headers, payload });
}

describe("POST /libraries/:id/package/refresh", () => {
  it("a resposta traz os pacotes complementares (mesmo schema do detalhe)", async () => {
    const response = await send("POST", "/libraries/library-1/package/refresh", {
      repository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue(linked),
      }),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().companionPackages).toEqual([
      { packageName: "postcss", dev: false },
    ]);
  });

  it("rebusca o pacote vinculado e responde 200 com os metadados novos", async () => {
    const getPackage = vi
      .fn()
      .mockResolvedValue({ ...info, latestVersion: "4.2.0" });

    const response = await send(
      "POST",
      "/libraries/library-1/package/refresh",
      {
        repository: fakeRepository({
          findLibraryById: vi.fn().mockResolvedValue(linked),
        }),
        getPackage,
      },
    );

    expect(response.statusCode).toBe(200);
    expect(getPackage).toHaveBeenCalledWith("tailwindcss");
    expect(response.json().package.latestVersion).toBe("4.2.0");
  });

  it("409 quando a biblioteca não tem vínculo", async () => {
    const getPackage = vi.fn();

    const response = await send(
      "POST",
      "/libraries/library-1/package/refresh",
      {
        getPackage,
      },
    );

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatch(/não está vinculada/);
    expect(getPackage).not.toHaveBeenCalled();
  });

  it("404 quando o pacote vinculado sumiu do npm", async () => {
    const response = await send(
      "POST",
      "/libraries/library-1/package/refresh",
      {
        repository: fakeRepository({
          findLibraryById: vi.fn().mockResolvedValue(linked),
        }),
        getPackage: vi
          .fn()
          .mockRejectedValue(new NpmPackageNotFoundError("tailwindcss")),
      },
    );

    expect(response.statusCode).toBe(404);
  });

  it("502 quando o npm está indisponível", async () => {
    const response = await send(
      "POST",
      "/libraries/library-1/package/refresh",
      {
        repository: fakeRepository({
          findLibraryById: vi.fn().mockResolvedValue(linked),
        }),
        getPackage: vi
          .fn()
          .mockRejectedValue(new NpmRegistryUnavailableError()),
      },
    );

    expect(response.statusCode).toBe(502);
  });

  it("404 quando a biblioteca não existe", async () => {
    const response = await send("POST", "/libraries/x/package/refresh", {
      repository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue(undefined),
      }),
    });

    expect(response.statusCode).toBe(404);
  });

  it("401 sem token", async () => {
    const response = await send(
      "POST",
      "/libraries/library-1/package/refresh",
      {
        headers: {},
      },
    );

    expect(response.statusCode).toBe(401);
  });
});
