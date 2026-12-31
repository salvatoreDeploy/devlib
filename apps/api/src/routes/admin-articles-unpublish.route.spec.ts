import { describe, expect, it } from "vitest";
import {
  buildArticlesApp,
  itOnlyReachesOwnArticles,
  itRequiresAuthorOrAdmin,
  published,
} from "../../test/admin-articles";

const URL = "/admin/articles/article-1/unpublish";

describe("POST /admin/articles/:id/unpublish", () => {
  it("retorna 200 com o artigo de volta a rascunho, guardando a data da publicação", async () => {
    const { request } = buildArticlesApp({ article: published });

    const response = await request("POST", URL);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({
      status: "draft",
      publishedAt: published.publishedAt?.toISOString(),
    });
  });

  itOnlyReachesOwnArticles("POST", URL);
  itRequiresAuthorOrAdmin("POST", URL);
});
