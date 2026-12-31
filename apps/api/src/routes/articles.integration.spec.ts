import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users } from "@devlib/db";
import { buildServer } from "../server";
import { getTestDb } from "../../test/integration/test-db";
import { bearer, signUp } from "../../test/integration/http";

describe("/articles (Postgres real)", () => {
  it("o artigo aparece sem login ao ser publicado e some ao ser despublicado", async () => {
    const app = buildServer();
    const { userId, accessToken } = await signUp(
      app,
      "ana@example.com",
      "senha-forte-123",
    );
    await getTestDb()
      .update(users)
      .set({ role: "author", name: "Ana" })
      .where(eq(users.id, userId));
    const admin = (path: string, payload?: object) =>
      app.inject({
        method: "POST",
        url: `/admin/articles${path}`,
        headers: bearer(accessToken),
        payload,
      });
    const get = (path = "") =>
      app.inject({ method: "GET", url: `/articles${path}` });

    const { id } = (
      await admin("", {
        title: "Guia de ORM",
        category: "guides",
        summary: "Resumo",
        body: "# Corpo",
      })
    ).json();
    const draft = await get("/guia-de-orm");
    expect(draft.statusCode).toBe(404);
    expect((await get()).json().total).toBe(0);

    await admin(`/${id}/publish`);

    const list = await get();
    expect(list.json()).toMatchObject({
      total: 1,
      items: [{ slug: "guia-de-orm", author: { name: "Ana" } }],
    });
    const article = await get("/guia-de-orm");
    expect(article.json().body).toBe("# Corpo");
    for (const response of [list, article]) {
      expect(response.body).not.toContain("ana@example.com");
      expect(response.body).not.toContain(userId);
    }

    await admin(`/${id}/unpublish`);

    const unpublished = await get("/guia-de-orm");
    expect(unpublished.statusCode).toBe(404);
    // rascunho, despublicado e inexistente não se distinguem
    expect(unpublished.json()).toEqual(draft.json());
    expect((await get("/nunca-existiu")).json()).toEqual(draft.json());
  });
});
