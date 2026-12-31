import { describe, expect, it } from "vitest";
import {
  buildArticlesApp,
  draft,
  itOnlyReachesOwnArticles,
  itRequiresAuthorOrAdmin,
  published,
} from "../../test/admin-articles";

const URL = "/admin/articles/article-1";

describe("DELETE /admin/articles/:id", () => {
  it.each([
    ["rascunho", draft],
    ["publicado", published],
  ])("retorna 204 e exclui o artigo %s", async (_caso, article) => {
    const { request, articlesRepository } = buildArticlesApp({ article });

    const response = await request("DELETE", URL);

    expect(response.statusCode).toBe(204);
    expect(response.body).toBe("");
    expect(articlesRepository.deleteArticle).toHaveBeenCalledWith("article-1");
  });

  itOnlyReachesOwnArticles("DELETE", URL);
  itRequiresAuthorOrAdmin("DELETE", URL);
});
