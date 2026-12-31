import { describe, expect, it, vi } from "vitest";
import {
  getPublicArticle,
  listPublicArticles,
  PublicArticleNotFoundError,
  type PublicArticlesRepository,
} from "./public-articles.service";

const article = {
  title: "Guia de ORM",
  slug: "guia-de-orm",
  summary: "Resumo",
  category: "guides" as const,
  publishedAt: new Date("2026-12-01T00:00:00Z"),
  readingMinutes: 3,
  author: { name: "Ana", avatarUrl: null },
  body: "# Corpo",
};

function fakeRepository(
  overrides: Partial<PublicArticlesRepository> = {},
): PublicArticlesRepository {
  return {
    countArticles: vi.fn().mockResolvedValue(0),
    listArticles: vi.fn().mockResolvedValue([]),
    countByCategory: vi.fn().mockResolvedValue([]),
    findBySlug: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("listPublicArticles", () => {
  it("repassa busca e categoria, em páginas de 10", async () => {
    const repository = fakeRepository({
      countArticles: vi.fn().mockResolvedValue(25),
    });

    const result = await listPublicArticles(repository, {
      q: "orm",
      category: "guides",
      page: 2,
    });

    const filters = { q: "orm", category: "guides" };
    expect(repository.countArticles).toHaveBeenCalledWith(filters);
    expect(repository.listArticles).toHaveBeenCalledWith(filters, {
      limit: 10,
      offset: 10,
    });
    expect(result).toMatchObject({ total: 25, page: 2, pageSize: 10 });
  });

  it.each([
    [25, 3, 20],
    [0, 1, 0],
  ])(
    "com %i artigos, página além da última responde a página %i",
    async (total, page, offset) => {
      const repository = fakeRepository({
        countArticles: vi.fn().mockResolvedValue(total),
      });

      const result = await listPublicArticles(repository, { page: 99 });

      expect(result.page).toBe(page);
      expect(repository.listArticles).toHaveBeenCalledWith(expect.anything(), {
        limit: 10,
        offset,
      });
    },
  );

  it("traz as cinco categorias em ordem fixa, com zero nas que não têm artigo", async () => {
    const repository = fakeRepository({
      countByCategory: vi.fn().mockResolvedValue([
        { category: "guides", total: 4 },
        { category: "decisions", total: 2 },
      ]),
    });

    const { categories } = await listPublicArticles(repository, { page: 1 });

    expect(categories).toEqual([
      { category: "decisions", total: 2 },
      { category: "versioning", total: 0 },
      { category: "security", total: 0 },
      { category: "guides", total: 4 },
      { category: "open_source", total: 0 },
    ]);
  });
});

describe("getPublicArticle", () => {
  it("devolve o artigo do slug", async () => {
    const repository = fakeRepository({
      findBySlug: vi.fn().mockResolvedValue(article),
    });

    expect(await getPublicArticle(repository, "guia-de-orm")).toEqual(article);
    expect(repository.findBySlug).toHaveBeenCalledWith("guia-de-orm");
  });

  it("slug sem artigo publicado é 'não encontrado'", async () => {
    await expect(getPublicArticle(fakeRepository(), "nada")).rejects.toThrow(
      PublicArticleNotFoundError,
    );
  });

  it.each(["Guia de ORM", "guia\u0000", "a".repeat(101)])(
    "slug fora do formato (%j) é 'não encontrado', sem consultar o banco",
    async (slug) => {
      const repository = fakeRepository();

      await expect(getPublicArticle(repository, slug)).rejects.toThrow(
        PublicArticleNotFoundError,
      );
      expect(repository.findBySlug).not.toHaveBeenCalled();
    },
  );
});
