import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";

const article = {
  title: "Guia de ORM",
  slug: "guia-de-orm",
  summary: "Resumo",
  category: "guides" as const,
  publishedAt: new Date("2026-12-01T00:00:00Z"),
  readingMinutes: 3,
  author: { name: null, avatarUrl: null },
  body: "# Corpo\n\n<b>como foi escrito</b>",
};

function get(slug: string, found?: object) {
  const app = buildServer({
    publicArticlesRepository: {
      countArticles: vi.fn(),
      listArticles: vi.fn(),
      countByCategory: vi.fn(),
      findBySlug: vi.fn().mockResolvedValue(found),
    },
  });
  return app.inject({ method: "GET", url: `/articles/${slug}` });
}

describe("GET /articles/:slug", () => {
  it("retorna 200 sem token, com o corpo em markdown como foi escrito", async () => {
    const response = await get("guia-de-orm", article);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ...article,
      publishedAt: "2026-12-01T00:00:00.000Z",
    });
  });

  it("não deixa sair e-mail nem id do autor, mesmo que o repositório devolva", async () => {
    const response = await get("guia-de-orm", {
      ...article,
      author: { ...article.author, id: "ana", email: "ana@example.com" },
    });

    expect(response.json().author).toEqual({ name: null, avatarUrl: null });
  });

  it.each(["nao-existe", "Fora%20do%20formato"])(
    "retorna 404 com o slug %s",
    async (slug) => {
      const response = await get(slug);

      expect(response.statusCode).toBe(404);
      expect(response.json()).toEqual({ error: "Artigo não encontrado" });
    },
  );
});
