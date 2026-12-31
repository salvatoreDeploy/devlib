import { expect, it, vi } from "vitest";
import type { UserRole } from "@devlib/db";
import { buildServer } from "../src/server";
import { signAccessToken } from "../src/services/token.service";
import type { AuthConfig } from "../src/config/env";
import type {
  ArticleRecord,
  ArticlesRepository,
} from "../src/services/articles.service";

// Montagem comum das specs de /admin/articles: o usuário do token é "ana".

const authConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

const authorization = `Bearer ${signAccessToken(
  { sub: "ana", email: "ana@example.com" },
  authConfig.jwtSecret,
  authConfig.accessExpiresIn,
)}`;

const CREATED_AT = "2026-12-31T00:00:00.000Z";

export const draft: ArticleRecord = {
  id: "article-1",
  authorId: "ana",
  title: "Guia de ORM",
  slug: "guia-de-orm",
  summary: "Resumo",
  category: "guides",
  body: "# Corpo",
  status: "draft",
  publishedAt: null,
  createdAt: new Date(CREATED_AT),
  updatedAt: new Date(CREATED_AT),
};

export const published: ArticleRecord = {
  ...draft,
  status: "published",
  publishedAt: new Date(CREATED_AT),
};

export const draftJson = {
  ...draft,
  createdAt: CREATED_AT,
  updatedAt: CREATED_AT,
};

export function uniqueViolation() {
  return Object.assign(new Error("duplicate key"), { code: "23505" });
}

export function buildArticlesApp({
  role = "author",
  article,
  overrides = {},
}: {
  role?: UserRole;
  article?: ArticleRecord;
  overrides?: Partial<ArticlesRepository>;
} = {}) {
  const articlesRepository: ArticlesRepository = {
    findSlugsStartingWith: vi.fn().mockResolvedValue([]),
    insertArticle: vi.fn(async (data) => ({
      ...draft,
      summary: "",
      body: "",
      ...data,
    })),
    findArticleById: vi.fn().mockResolvedValue(article),
    updateArticle: vi.fn(async (_id, data) =>
      article ? { ...article, ...data } : undefined,
    ),
    deleteArticle: vi.fn().mockResolvedValue(undefined),
    countArticles: vi.fn().mockResolvedValue(0),
    listArticles: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
  const app = buildServer({
    articlesRepository,
    usersRepository: {
      findUserById: vi.fn().mockResolvedValue({
        id: "ana",
        email: "ana@example.com",
        name: "Ana",
        avatarUrl: null,
        role,
        passwordHash: "hash",
        createdAt: new Date(CREATED_AT),
        updatedAt: new Date(CREATED_AT),
      }),
      findUserByEmail: vi.fn(),
      insertUser: vi.fn(),
      updateUser: vi.fn(),
    },
    authConfig,
  });

  return {
    articlesRepository,
    request: (
      method: "GET" | "POST" | "PATCH" | "DELETE",
      url: string,
      payload?: object,
      headers: Record<string, string> = { authorization },
    ) => app.inject({ method, url, payload, headers }),
  };
}

function expectUntouched(repository: ArticlesRepository) {
  for (const method of Object.values(repository)) {
    expect(method).not.toHaveBeenCalled();
  }
}

// toda rota de /admin/articles passa por aqui
export function itRequiresAuthorOrAdmin(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  payload?: object,
) {
  it("retorna 403 pro papel user, sem tocar nos artigos", async () => {
    const { request, articlesRepository } = buildArticlesApp({
      role: "user",
      article: draft,
    });

    const response = await request(method, url, payload);

    expect(response.statusCode).toBe(403);
    expectUntouched(articlesRepository);
  });

  it("retorna 401 quando não há token de acesso", async () => {
    const { request, articlesRepository } = buildArticlesApp({
      article: draft,
    });

    const response = await request(method, url, payload, {});

    expect(response.statusCode).toBe(401);
    expectUntouched(articlesRepository);
  });
}

// inexistente e de outro autor respondem igual; o admin alcança o de qualquer um
export function itOnlyReachesOwnArticles(
  method: "GET" | "POST" | "PATCH" | "DELETE",
  url: string,
  payload?: object,
) {
  it("retorna a mesma resposta 404 pra artigo inexistente e de outro autor, sem gravar", async () => {
    const missing = buildArticlesApp();
    const foreign = buildArticlesApp({
      article: { ...draft, authorId: "bia" },
    });

    const responses = [
      await missing.request(method, url, payload),
      await foreign.request(method, url, payload),
    ];

    for (const response of responses) {
      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: "Artigo não encontrado" });
    }
    expect(foreign.articlesRepository.updateArticle).not.toHaveBeenCalled();
    expect(foreign.articlesRepository.deleteArticle).not.toHaveBeenCalled();
  });

  it("o admin alcança o artigo de outro autor", async () => {
    const { request } = buildArticlesApp({
      role: "admin",
      article: { ...draft, authorId: "bia" },
    });

    const response = await request(method, url, payload);

    expect(response.statusCode).toBeLessThan(300);
  });
}
