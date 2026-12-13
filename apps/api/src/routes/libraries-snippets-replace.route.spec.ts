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

function savedRows(input: { title: string; content: string }[]) {
  return input.map((snippet, position) => ({
    id: `snippet-${position}`,
    libraryId: "library-1",
    ...snippet,
    position,
    createdAt: new Date("2026-12-13T00:00:00Z"),
  }));
}

function fakeRepository(
  overrides: Partial<LibrarySnippetsRepository> = {},
): LibrarySnippetsRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(library),
    listLibrarySnippets: vi.fn().mockResolvedValue([]),
    replaceLibrarySnippets: vi.fn(
      async (_libraryId: string, input: { title: string; content: string }[]) =>
        savedRows(input),
    ),
    ...overrides,
  };
}

function put(
  app: ReturnType<typeof buildServer>,
  payload: unknown,
  libraryId = "library-1",
) {
  return app.inject({
    method: "PUT",
    url: `/libraries/${libraryId}/snippets`,
    headers: { authorization: authHeader() },
    payload: payload as Record<string, unknown>,
  });
}

describe("PUT /libraries/:id/snippets", () => {
  it("retorna 200 com a lista gravada; título com trim, conteúdo como veio", async () => {
    const repository = fakeRepository();
    const app = buildServer({
      librarySnippetsRepository: repository,
      authConfig: fakeAuthConfig,
    });

    const response = await put(app, {
      snippets: [
        { title: "  drizzle.config.ts ", content: "export default {};\n" },
        { title: "src/db/index.ts", content: "  const db = drizzle();\n\n" },
      ],
    });

    expect(response.statusCode).toBe(200);
    expect(repository.replaceLibrarySnippets).toHaveBeenCalledWith(
      "library-1",
      [
        { title: "drizzle.config.ts", content: "export default {};\n" },
        { title: "src/db/index.ts", content: "  const db = drizzle();\n\n" },
      ],
    );
    expect(response.json()).toEqual([
      {
        id: "snippet-0",
        title: "drizzle.config.ts",
        content: "export default {};\n",
        position: 0,
      },
      {
        id: "snippet-1",
        title: "src/db/index.ts",
        content: "  const db = drizzle();\n\n",
        position: 1,
      },
    ]);
  });

  it("lista vazia apaga todos os snippets (200 com [])", async () => {
    const repository = fakeRepository();
    const app = buildServer({
      librarySnippetsRepository: repository,
      authConfig: fakeAuthConfig,
    });

    const response = await put(app, { snippets: [] });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
    expect(repository.replaceLibrarySnippets).toHaveBeenCalledWith(
      "library-1",
      [],
    );
  });

  it("aceita exatamente 10 snippets, título com 120 caracteres e conteúdo com 10.000", async () => {
    const app = buildServer({
      librarySnippetsRepository: fakeRepository(),
      authConfig: fakeAuthConfig,
    });
    const snippets = Array.from({ length: 10 }, (_, i) => ({
      title: i === 0 ? "t".repeat(120) : `arquivo-${i}.ts`,
      content: i === 0 ? "x".repeat(10_000) : "ok",
    }));

    const response = await put(app, { snippets });

    expect(response.statusCode).toBe(200);
  });

  describe("validação (400, sem gravar)", () => {
    const valid = { title: "a.ts", content: "a" };
    const cases: [string, unknown][] = [
      ["sem a chave snippets", {}],
      ["snippets não é lista", { snippets: "a.ts" }],
      [
        "mais de 10 snippets",
        {
          snippets: Array.from({ length: 11 }, (_, i) => ({
            title: `arquivo-${i}.ts`,
            content: "a",
          })),
        },
      ],
      ["título vazio", { snippets: [{ ...valid, title: "" }] }],
      ["título só com espaços", { snippets: [{ ...valid, title: "   " }] }],
      [
        "título com mais de 120 caracteres",
        { snippets: [{ ...valid, title: "t".repeat(121) }] },
      ],
      ["conteúdo vazio", { snippets: [{ ...valid, content: "" }] }],
      [
        "conteúdo só com espaços e quebras",
        { snippets: [{ ...valid, content: "  \n\t " }] },
      ],
      [
        "conteúdo com mais de 10.000 caracteres",
        { snippets: [{ ...valid, content: "x".repeat(10_001) }] },
      ],
      [
        "títulos repetidos (sem diferenciar maiúsculas e espaços nas pontas)",
        {
          snippets: [
            { title: "Schema.ts", content: "a" },
            { title: " schema.ts ", content: "b" },
          ],
        },
      ],
    ];

    for (const [name, payload] of cases) {
      it(name, async () => {
        const repository = fakeRepository();
        const app = buildServer({
          librarySnippetsRepository: repository,
          authConfig: fakeAuthConfig,
        });

        const response = await put(app, payload);

        expect(response.statusCode).toBe(400);
        expect(repository.replaceLibrarySnippets).not.toHaveBeenCalled();
      });
    }
  });

  it("retorna 404 quando a biblioteca não existe", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });
    const app = buildServer({
      librarySnippetsRepository: repository,
      authConfig: fakeAuthConfig,
    });

    const response = await put(app, { snippets: [] }, "library-x");

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Biblioteca não encontrada" });
    expect(repository.replaceLibrarySnippets).not.toHaveBeenCalled();
  });

  it("retorna 401 quando não há token de acesso", async () => {
    const app = buildServer({
      librarySnippetsRepository: fakeRepository(),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "PUT",
      url: "/libraries/library-1/snippets",
      payload: { snippets: [] },
    });

    expect(response.statusCode).toBe(401);
  });
});
