import { describe, expect, it } from "vitest";
import {
  buildArticlesApp,
  draft,
  draftJson,
  itOnlyReachesOwnArticles,
  itRequiresAuthorOrAdmin,
} from "../../test/admin-articles";

const URL = "/admin/articles/article-1";

describe("GET /admin/articles/:id", () => {
  it("retorna 200 com o artigo, inclusive o corpo", async () => {
    const { request } = buildArticlesApp({ article: draft });

    const response = await request("GET", URL);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual(draftJson);
  });

  itOnlyReachesOwnArticles("GET", URL);
  itRequiresAuthorOrAdmin("GET", URL);
});
