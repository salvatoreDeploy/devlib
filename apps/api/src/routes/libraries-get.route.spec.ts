import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { LibraryCompanionPackagesRepository } from "../services/library-companion-packages.service";
import type { AuthConfig } from "../config/env";

const fakeAuthConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

function authHeader(userId = "user-1") {
  const token = signAccessToken(
    { sub: userId, email: "ana@example.com" },
    fakeAuthConfig.jwtSecret,
    fakeAuthConfig.accessExpiresIn,
  );
  return `Bearer ${token}`;
}

// o detalhe lê a biblioteca e os pacotes complementares pelo mesmo
// repositório (o de complementares já traz findLibraryById)
function fakeRepository(
  overrides: Partial<LibraryCompanionPackagesRepository> = {},
): LibraryCompanionPackagesRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(undefined),
    listLibraryCompanionPackages: vi.fn().mockResolvedValue([]),
    replaceLibraryCompanionPackages: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
}

describe("GET /libraries/:id", () => {
  it("inclui o bloco package: null sem vínculo, objeto com vínculo", async () => {
    const base = {
      id: "library-1",
      name: "tailwind css",
      categoryId: null,
      notes: null,
      createdAt: new Date("2026-09-03T00:00:00Z"),
      updatedAt: new Date("2026-09-03T00:00:00Z"),
    };
    const linkedLibrary = {
      ...base,
      ecosystem: "npm",
      packageName: "tailwindcss",
      latestVersion: "4.1.0",
      deprecated: null,
      packageDescription: null,
      license: "MIT",
      homepageUrl: "https://tailwindcss.com",
      repositoryUrl: null,
      packageCheckedAt: new Date("2026-12-01T00:00:00Z"),
      peerDependencies: [
        { packageName: "postcss", versionRange: "^8", optional: false },
        { packageName: "@types/node", versionRange: "*", optional: true },
      ],
    };
    const findLibraryById = vi
      .fn()
      .mockResolvedValueOnce(base)
      .mockResolvedValueOnce(linkedLibrary);
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository({ findLibraryById }),
      authConfig: fakeAuthConfig,
    });
    const get = () =>
      app.inject({
        method: "GET",
        url: "/libraries/library-1",
        headers: { authorization: authHeader() },
      });

    expect((await get()).json().package).toBeNull();
    expect((await get()).json().package).toEqual({
      ecosystem: "npm",
      name: "tailwindcss",
      latestVersion: "4.1.0",
      deprecated: null,
      description: null,
      license: "MIT",
      homepageUrl: "https://tailwindcss.com",
      repositoryUrl: null,
      checkedAt: "2026-12-01T00:00:00.000Z",
      peerDependencies: [
        { packageName: "postcss", versionRange: "^8", optional: false },
        { packageName: "@types/node", versionRange: "*", optional: true },
      ],
    });
  });

  it("package.peerDependencies é null quando o pacote nunca foi verificado (vinculado pela importação)", async () => {
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue({
          id: "library-1",
          name: "tailwind css",
          categoryId: null,
          notes: null,
          createdAt: new Date("2026-09-03T00:00:00Z"),
          updatedAt: new Date("2026-09-03T00:00:00Z"),
          ecosystem: "npm",
          packageName: "tailwindcss",
          latestVersion: null,
          deprecated: null,
          packageDescription: null,
          license: null,
          homepageUrl: null,
          repositoryUrl: null,
          packageCheckedAt: null,
          peerDependencies: null,
        }),
      }),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1",
      headers: { authorization: authHeader() },
    });

    expect(response.json().package.peerDependencies).toBeNull();
  });

  it("inclui companionPackages (packageName + dev, na ordem); [] sem nenhum", async () => {
    const library = {
      id: "library-1",
      name: "Drizzle ORM",
      categoryId: null,
      notes: null,
      createdAt: new Date("2026-09-03T00:00:00Z"),
      updatedAt: new Date("2026-09-03T00:00:00Z"),
      ecosystem: "npm",
      packageName: "drizzle-orm",
    };
    const companion = (position: number, packageName: string, dev: boolean) => ({
      id: `companion-${position}`,
      libraryId: "library-1",
      packageName,
      dev,
      position,
      createdAt: new Date("2026-12-17T00:00:00Z"),
    });
    const listLibraryCompanionPackages = vi
      .fn()
      .mockResolvedValueOnce([
        companion(0, "pg", false),
        companion(1, "drizzle-kit", true),
      ])
      .mockResolvedValueOnce([]);
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue(library),
        listLibraryCompanionPackages,
      }),
      authConfig: fakeAuthConfig,
    });
    const get = () =>
      app.inject({
        method: "GET",
        url: "/libraries/library-1",
        headers: { authorization: authHeader() },
      });

    expect((await get()).json().companionPackages).toEqual([
      { packageName: "pg", dev: false },
      { packageName: "drizzle-kit", dev: true },
    ]);
    expect((await get()).json().companionPackages).toEqual([]);
    expect(listLibraryCompanionPackages).toHaveBeenCalledWith("library-1");
  });

  it("retorna 200 com a biblioteca quando existe", async () => {
    const library = {
      id: "library-1",
      name: "drizzle-orm",
      categoryId: "category-1",
      notes: null,
      createdAt: new Date("2026-09-03T00:00:00Z"),
      updatedAt: new Date("2026-09-03T00:00:00Z"),
    };
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue(library),
      }),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1",
      headers: { authorization: authHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ id: "library-1" });
  });

  it("não devolve mais configSnippet (substituído por /libraries/:id/snippets)", async () => {
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue({
          id: "library-1",
          name: "drizzle-orm",
          categoryId: null,
          notes: null,
          createdAt: new Date("2026-09-03T00:00:00Z"),
          updatedAt: new Date("2026-09-03T00:00:00Z"),
        }),
      }),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1",
      headers: { authorization: authHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).not.toHaveProperty("configSnippet");
  });

  it("retorna 404 quando a biblioteca não existe", async () => {
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository(),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/00000000-0000-0000-0000-000000000000",
      headers: { authorization: authHeader() },
    });

    expect(response.statusCode).toBe(404);
  });

  it("retorna 401 quando não há token de acesso", async () => {
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository(),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1",
    });

    expect(response.statusCode).toBe(401);
  });
});
