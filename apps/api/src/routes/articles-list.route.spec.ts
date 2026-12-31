import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import type { PublicArticlesRepository } from "../services/public-articles.service";

const item = {
  title: "Guia de ORM",
  slug: "guia-de-orm",
  summary: "Resumo",
  category: "guides" as const,
  publishedAt: new Date("2026-12-01T00:00:00Z"),
  readingMinutes: 3,
  author: { name: "Ana", avatarUrl: "/uploads/avatars/ana.png" },
};

function buildApp(overrides: Partial<PublicArticlesRepository> = {}) {
  const publicArticlesRepository: PublicArticlesRepository = {
    countArticles: vi.fn().mockResolvedValue(1),
    listArticles: vi.fn().mockResolvedValue([item]),
    countByCategory: vi
      .fn()
      .mockResolvedValue([{ category: "guides", total: 1 }]),
    findBySlug: vi.fn(),
    ...overrides,
  };
  const app = buildServer({ publicArticlesRepository });
  return {
    publicArticlesRepository,
    get: (query = "") =>
      app.inject({ method: "GET", url: `/articles${query}` }),
  };
}

describe("GET /articles", () => {
  it("retorna 200 sem token, com a página e a contagem por categoria", async () => {
    const { get } = buildApp();

    const response = await get();

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      items: [{ ...item, publishedAt: "2026-12-01T00:00:00.000Z" }],
      total: 1,
      page: 1,
      pageSize: 10,
      categories: [
        { category: "decisions", total: 0 },
        { category: "versioning", total: 0 },
        { category: "security", total: 0 },
        { category: "guides", total: 1 },
        { category: "open_source", total: 0 },
      ],
    });
  });

  it("não deixa sair campo a mais, mesmo que o repositório devolva", async () => {
    const { get } = buildApp({
      listArticles: vi.fn().mockResolvedValue([
        {
          ...item,
          body: "# Corpo",
          status: "published",
          author: { ...item.author, id: "ana", email: "ana@example.com" },
        },
      ]),
    });

    const response = await get();

    expect(response.json().items).toEqual([
      { ...item, publishedAt: "2026-12-01T00:00:00.000Z" },
    ]);
  });

  it("repassa busca sem espaços nas pontas, categoria e página", async () => {
    const { get, publicArticlesRepository } = buildApp({
      countArticles: vi.fn().mockResolvedValue(25),
    });

    await get("?q=%20orm%20&category=guides&page=2");

    expect(publicArticlesRepository.listArticles).toHaveBeenCalledWith(
      { q: "orm", category: "guides" },
      { limit: 10, offset: 10 },
    );
  });

  it.each(["page=0", "page=abc", "category=receitas", `q=${"a".repeat(101)}`])(
    "retorna 400 com ?%s",
    async (query) => {
      const { get, publicArticlesRepository } = buildApp();

      expect((await get(`?${query}`)).statusCode).toBe(400);
      expect(publicArticlesRepository.listArticles).not.toHaveBeenCalled();
    },
  );
});
