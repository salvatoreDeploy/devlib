import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { LibrariesRepository } from "../services/libraries.service";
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

function fakeLibrariesRepository(
  overrides: Partial<LibrariesRepository> = {},
): LibrariesRepository {
  return {
    insertLibrary: vi.fn().mockResolvedValue(undefined),
    findLibraries: vi.fn().mockResolvedValue([]),
    findLibraryById: vi.fn().mockResolvedValue(undefined),
    findLibraryByName: vi.fn().mockResolvedValue(undefined),
    updateLibrary: vi.fn().mockResolvedValue(undefined),
    deleteLibrary: vi.fn().mockResolvedValue(undefined),
    findCategoryById: vi.fn().mockResolvedValue(undefined),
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
    };
    const findLibraryById = vi
      .fn()
      .mockResolvedValueOnce(base)
      .mockResolvedValueOnce(linkedLibrary);
    const app = buildServer({
      librariesRepository: fakeLibrariesRepository({ findLibraryById }),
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
    });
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
      librariesRepository: fakeLibrariesRepository({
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

  it("devolve configSnippet: o texto quando existe, null quando não", async () => {
    const library = {
      id: "library-1",
      name: "drizzle-orm",
      categoryId: null,
      notes: null,
      createdAt: new Date("2026-09-03T00:00:00Z"),
      updatedAt: new Date("2026-09-03T00:00:00Z"),
    };
    const findLibraryById = vi
      .fn()
      .mockResolvedValueOnce({ ...library, configSnippet: "dialect: pg\n" })
      .mockResolvedValueOnce(library);
    const app = buildServer({
      librariesRepository: fakeLibrariesRepository({ findLibraryById }),
      authConfig: fakeAuthConfig,
    });

    const withSnippet = await app.inject({
      method: "GET",
      url: "/libraries/library-1",
      headers: { authorization: authHeader() },
    });
    const withoutSnippet = await app.inject({
      method: "GET",
      url: "/libraries/library-1",
      headers: { authorization: authHeader() },
    });

    expect(withSnippet.json().configSnippet).toBe("dialect: pg\n");
    expect(withoutSnippet.json().configSnippet).toBeNull();
  });

  it("retorna 404 quando a biblioteca não existe", async () => {
    const app = buildServer({
      librariesRepository: fakeLibrariesRepository(),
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
      librariesRepository: fakeLibrariesRepository(),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1",
    });

    expect(response.statusCode).toBe(401);
  });
});
