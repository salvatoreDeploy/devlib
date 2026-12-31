import { describe, expect, it } from "vitest";
import {
  buildArticlesApp,
  draft,
  itOnlyReachesOwnArticles,
  itRequiresAuthorOrAdmin,
} from "../../test/admin-articles";

const URL = "/admin/articles/article-1/publish";

describe("POST /admin/articles/:id/publish", () => {
  it("retorna 200 com o artigo publicado e a data", async () => {
    const { request } = buildArticlesApp({ article: draft });

    const response = await request("POST", URL);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      id: "article-1",
      status: "published",
      publishedAt: expect.any(String),
    });
  });

  it.each([{ summary: "" }, { body: "  " }])(
    "retorna 409 quando falta conteúdo (%j), sem gravar",
    async (missing) => {
      const { request, articlesRepository } = buildArticlesApp({
        article: { ...draft, ...missing },
      });

      const response = await request("POST", URL);

      expect(response.statusCode).toBe(409);
      expect(response.json().error).toMatch(/resumo e corpo/);
      expect(articlesRepository.updateArticle).not.toHaveBeenCalled();
    },
  );

  itOnlyReachesOwnArticles("POST", URL);
  itRequiresAuthorOrAdmin("POST", URL);
});
