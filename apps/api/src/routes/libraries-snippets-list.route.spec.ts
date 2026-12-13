import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { LibrarySnippetsRepository } from "../services/library-snippets.service";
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

const library = {
  id: "library-1",
  name: "drizzle-orm",
  categoryId: null,
  notes: null,
  createdAt: new Date("2026-09-03T00:00:00Z"),
  updatedAt: new Date("2026-09-03T00:00:00Z"),
};

const snippets = [
  {
    id: "snippet-1",
    libraryId: "library-1",
    title: "drizzle.config.ts",
    content: "export default defineConfig({\n  dialect: 'postgresql',\n});\n",
    position: 0,
    createdAt: new Date("2026-12-13T00:00:00Z"),
  },
  {
    id: "snippet-2",
    libraryId: "library-1",
    title: "src/db/index.ts",
    content: "export const db = drizzle(pool);",
    position: 1,
    createdAt: new Date("2026-12-13T00:00:00Z"),
  },
];

function fakeRepository(
  overrides: Partial<LibrarySnippetsRepository> = {},
): LibrarySnippetsRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(library),
    listLibrarySnippets: vi.fn().mockResolvedValue(snippets),
    replaceLibrarySnippets: vi.fn().mockResolvedValue(snippets),
    ...overrides,
  };
}

describe("GET /libraries/:id/snippets", () => {
  it("retorna 200 com os snippets na ordem, com o conteúdo como foi gravado", async () => {
    const app = buildServer({
      librarySnippetsRepository: fakeRepository(),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1/snippets",
      headers: { authorization: authHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([
      {
        id: "snippet-1",
        title: "drizzle.config.ts",
        content:
          "export default defineConfig({\n  dialect: 'postgresql',\n});\n",
        position: 0,
      },
      {
        id: "snippet-2",
        title: "src/db/index.ts",
        content: "export const db = drizzle(pool);",
        position: 1,
      },
    ]);
  });

  it("retorna 200 com array vazio quando a biblioteca não tem snippets", async () => {
    const app = buildServer({
      librarySnippetsRepository: fakeRepository({
        listLibrarySnippets: vi.fn().mockResolvedValue([]),
      }),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1/snippets",
      headers: { authorization: authHeader() },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });

  it("retorna 404 quando a biblioteca não existe", async () => {
    const app = buildServer({
      librarySnippetsRepository: fakeRepository({
        findLibraryById: vi.fn().mockResolvedValue(undefined),
      }),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-x/snippets",
      headers: { authorization: authHeader() },
    });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Biblioteca não encontrada" });
  });

  it("retorna 401 quando não há token de acesso", async () => {
    const app = buildServer({
      librarySnippetsRepository: fakeRepository(),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "GET",
      url: "/libraries/library-1/snippets",
    });

    expect(response.statusCode).toBe(401);
  });
});
