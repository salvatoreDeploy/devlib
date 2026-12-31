import { describe, expect, it, vi } from "vitest";
import {
  buildArticlesApp,
  draftJson,
  itRequiresAuthorOrAdmin,
} from "../../test/admin-articles";

const URL = "/admin/articles";
const item = {
  id: draftJson.id,
  title: draftJson.title,
  slug: draftJson.slug,
  summary: draftJson.summary,
  category: draftJson.category,
  status: draftJson.status,
  publishedAt: draftJson.publishedAt,
  createdAt: draftJson.createdAt,
  updatedAt: draftJson.updatedAt,
  author: { id: "ana", name: "Ana", email: "ana@example.com" },
};

describe("GET /admin/articles", () => {
  it("retorna 200 com a página, sem o corpo dos artigos", async () => {
    const { request } = buildArticlesApp({
      overrides: {
        countArticles: vi.fn().mockResolvedValue(1),
        listArticles: vi.fn().mockResolvedValue([
          {
            ...item,
            createdAt: new Date(item.createdAt),
            updatedAt: new Date(item.updatedAt),
          },
        ]),
      },
    });

    const response = await request("GET", URL);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      items: [item],
      total: 1,
      page: 1,
      pageSize: 10,
    });
  });

  it.each([
    ["author", "ana"],
    ["admin", undefined],
  ] as const)(
    "com o papel %s, filtra pelo autor %s",
    async (role, authorId) => {
      const { request, articlesRepository } = buildArticlesApp({ role });

      await request("GET", URL);

      expect(articlesRepository.listArticles).toHaveBeenCalledWith(
        { authorId, q: undefined, status: undefined },
        { limit: 10, offset: 0 },
      );
    },
  );

  it("repassa busca sem espaços nas pontas, situação e página", async () => {
    const { request, articlesRepository } = buildArticlesApp({
      overrides: { countArticles: vi.fn().mockResolvedValue(25) },
    });

    const response = await request(
      "GET",
      `${URL}?q=%20orm%20&status=draft&page=2`,
    );

    expect(response.json().page).toBe(2);
    expect(articlesRepository.listArticles).toHaveBeenCalledWith(
      { authorId: "ana", q: "orm", status: "draft" },
      { limit: 10, offset: 10 },
    );
  });

  it.each(["page=0", "page=abc", "status=arquivado", `q=${"a".repeat(101)}`])(
    "retorna 400 com ?%s",
    async (query) => {
      const { request } = buildArticlesApp();

      expect((await request("GET", `${URL}?${query}`)).statusCode).toBe(400);
    },
  );

  itRequiresAuthorOrAdmin("GET", URL);
});
