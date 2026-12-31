import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { articles, users } from "@devlib/db";
import { createArticlesRepository } from "./articles.repository";
import {
  createArticle,
  listArticles,
  publishArticle,
} from "../services/articles.service";
import {
  getTestDb,
  insertUser,
  pgErrorCode,
} from "../../test/integration/test-db";

const NON_EXISTENT_ID = "00000000-0000-0000-0000-000000000000";

async function setup() {
  const repository = createArticlesRepository(getTestDb());
  const ana = await insertUser("ana@example.com");
  const bia = await insertUser("bia@example.com");
  const create = (
    title: string,
    authorId = ana.id,
    data: { summary?: string; body?: string } = {},
  ) =>
    createArticle(repository, {
      actor: { id: authorId, role: "author" },
      data: { title, category: "guides", ...data },
    });
  return { repository, ana, bia, create };
}

describe("createArticlesRepository (Postgres real)", () => {
  it("grava o rascunho com os padrões e o encontra pelo id", async () => {
    const { repository, ana, create } = await setup();

    const article = await create("Guia de ORM");

    expect(article).toMatchObject({
      authorId: ana.id,
      slug: "guia-de-orm",
      summary: "",
      body: "",
      status: "draft",
      publishedAt: null,
    });
    expect(await repository.findArticleById(article.id)).toEqual(article);
    expect(await repository.findArticleById(NON_EXISTENT_ID)).toBeUndefined();
  });

  it("5 artigos de mesmo título criados ao mesmo tempo ganham slugs diferentes", async () => {
    const { create } = await setup();

    const created = await Promise.all(
      Array.from({ length: 5 }, () => create("Guia de ORM")),
    );

    expect(created.map((article) => article.slug).sort()).toEqual([
      "guia-de-orm",
      "guia-de-orm-2",
      "guia-de-orm-3",
      "guia-de-orm-4",
      "guia-de-orm-5",
    ]);
  });

  it("updateArticle grava, avança updatedAt e devolve undefined pra id inexistente", async () => {
    const { repository, create } = await setup();
    const article = await create("Guia de ORM");

    const updated = await repository.updateArticle(article.id, {
      title: "Outro",
    });

    expect(updated).toMatchObject({ title: "Outro", slug: "guia-de-orm" });
    expect(updated!.updatedAt.getTime()).toBeGreaterThanOrEqual(
      article.updatedAt.getTime(),
    );
    expect(
      await repository.updateArticle(NON_EXISTENT_ID, { title: "X" }),
    ).toBeUndefined();
  });

  it("deleteArticle apaga só aquele artigo", async () => {
    const { repository, create } = await setup();
    const first = await create("Um");
    const second = await create("Dois");

    await repository.deleteArticle(first.id);

    expect(await repository.findArticleById(first.id)).toBeUndefined();
    expect(await repository.findArticleById(second.id)).toBeDefined();
  });

  it("lista por autor, busca no título e situação, com o autor e sem o corpo", async () => {
    const { repository, ana, bia, create } = await setup();
    const orm = await create("Guia de ORM", ana.id, {
      summary: "Resumo",
      body: "Corpo",
    });
    await create("100% seguro", ana.id);
    await create("Guia da Bia", bia.id);
    await publishArticle(repository, {
      actor: { id: ana.id, role: "author" },
      articleId: orm.id,
    });

    const titles = async (
      role: "author" | "admin",
      filters: { q?: string; status?: "draft" | "published" } = {},
    ) => {
      const { items, total } = await listArticles(repository, {
        actor: { id: ana.id, role },
        page: 1,
        ...filters,
      });
      expect(total).toBe(items.length);
      return items.map((item) => item.title).sort();
    };

    expect(await titles("author")).toEqual(["100% seguro", "Guia de ORM"]);
    expect(await titles("admin")).toHaveLength(3);
    expect(await titles("admin", { q: "GUIA" })).toEqual([
      "Guia da Bia",
      "Guia de ORM",
    ]);
    expect(await titles("admin", { q: "%" })).toEqual(["100% seguro"]);
    expect(await titles("author", { status: "published" })).toEqual([
      "Guia de ORM",
    ]);

    const [item] = (
      await listArticles(repository, {
        actor: { id: ana.id, role: "author" },
        q: "ORM",
        page: 1,
      })
    ).items;
    expect(item.author).toEqual({
      id: ana.id,
      name: null,
      email: "ana@example.com",
    });
    expect(item).not.toHaveProperty("body");
  });

  it("pagina do alterado mais recentemente pro mais antigo, sem repetir em empate", async () => {
    const { repository, ana, create } = await setup();
    await getTestDb()
      .insert(articles)
      .values(
        Array.from({ length: 11 }, (_, i) => ({
          authorId: ana.id,
          title: `Artigo ${i}`,
          slug: `artigo-${i}`,
          category: "guides" as const,
          updatedAt: new Date("2020-01-01T00:00:00Z"),
        })),
      );
    await create("Recente");

    const page = (number: number) =>
      listArticles(repository, {
        actor: { id: ana.id, role: "author" },
        page: number,
      });
    const [first, second] = [await page(1), await page(2)];

    expect(first.items[0].title).toBe("Recente");
    const ids = [...first.items, ...second.items].map((item) => item.id);
    expect(new Set(ids).size).toBe(12);
  });

  it("o banco recusa categoria inválida e publicado incompleto (23514)", async () => {
    const { ana } = await setup();
    const base = {
      authorId: ana.id,
      title: "T",
      slug: "t",
      category: "guides" as const,
    };
    const insertError = (data: object) =>
      getTestDb()
        .insert(articles)
        .values({ ...base, ...data })
        .then(
          () => undefined,
          (error: unknown) => pgErrorCode(error),
        );
    const complete = { summary: "R", body: "C", publishedAt: new Date() };

    expect(await insertError({ category: "outra" })).toBe("23514");
    expect(await insertError({ status: "arquivado" })).toBe("23514");
    for (const missing of [
      { summary: "" },
      { body: "" },
      { publishedAt: null },
    ]) {
      expect(
        await insertError({ status: "published", ...complete, ...missing }),
      ).toBe("23514");
    }
    expect(
      await insertError({ status: "published", ...complete }),
    ).toBeUndefined();
  });

  it("usuário com artigos não pode ser apagado (23503)", async () => {
    const { ana, create } = await setup();
    await create("Guia de ORM");

    const error = await getTestDb()
      .delete(users)
      .where(eq(users.id, ana.id))
      .catch((e: unknown) => e);

    // o Postgres usa 23001 pra RESTRICT em versões novas e 23503 até a 16
    expect(["23503", "23001"]).toContain(pgErrorCode(error));
  });
});
