import { describe, expect, it } from "vitest";
import { articles } from "@devlib/db";
import { getTestDb, insertUser } from "../../test/integration/test-db";
import { createPublicArticlesRepository } from "./public-articles.repository";

const PAGE = { limit: 10, offset: 0 };

async function setup() {
  const author = await insertUser("ana@example.com");
  const repository = createPublicArticlesRepository(getTestDb());

  async function insert(
    slug: string,
    data: Partial<typeof articles.$inferInsert> = {},
  ) {
    await getTestDb()
      .insert(articles)
      .values({
        authorId: author.id,
        title: slug,
        slug,
        category: "guides",
        summary: "Resumo",
        body: "Corpo",
        status: "published",
        publishedAt: new Date("2026-12-01T00:00:00Z"),
        ...data,
      });
  }

  const slugs = async (
    filters: Parameters<typeof repository.listArticles>[0] = {},
    page = PAGE,
  ) => (await repository.listArticles(filters, page)).map(({ slug }) => slug);

  return { repository, insert, slugs };
}

describe("createPublicArticlesRepository (Postgres real)", () => {
  it("rascunho e despublicado não aparecem em nenhuma consulta", async () => {
    const { repository, insert, slugs } = await setup();
    await insert("no-ar");
    await insert("rascunho", { status: "draft", publishedAt: null });
    // já foi publicado: a data continua preenchida
    await insert("despublicado", { status: "draft" });

    expect(await slugs()).toEqual(["no-ar"]);
    expect(await repository.countArticles({})).toBe(1);
    expect(await repository.countByCategory()).toEqual([
      { category: "guides", total: 1 },
    ]);
    expect(await repository.findBySlug("no-ar")).toBeDefined();
    expect(await repository.findBySlug("rascunho")).toBeUndefined();
    expect(await repository.findBySlug("despublicado")).toBeUndefined();
  });

  it("devolve só o que é público: nome e foto do autor, sem e-mail nem ids, e a lista sem o corpo", async () => {
    const { repository, insert } = await setup();
    await insert("guia");
    const publicFields = {
      title: "guia",
      slug: "guia",
      summary: "Resumo",
      category: "guides",
      publishedAt: new Date("2026-12-01T00:00:00Z"),
      readingMinutes: 1,
      author: { name: null, avatarUrl: null },
    };

    expect(await repository.listArticles({}, PAGE)).toEqual([publicFields]);
    expect(await repository.findBySlug("guia")).toEqual({
      ...publicFields,
      body: "Corpo",
    });
  });

  it("ordena do publicado mais recentemente pro mais antigo, sem repetir entre páginas", async () => {
    const { insert, slugs } = await setup();
    await insert("antigo", { publishedAt: new Date("2026-01-01T00:00:00Z") });
    await insert("novo", { publishedAt: new Date("2026-12-31T00:00:00Z") });
    // mesma data: o desempate precisa ser estável
    for (const slug of ["a", "b", "c", "d"]) await insert(slug);

    const pages = [
      ...(await slugs({}, { limit: 3, offset: 0 })),
      ...(await slugs({}, { limit: 3, offset: 3 })),
    ];

    expect(pages[0]).toBe("novo");
    expect(pages[5]).toBe("antigo");
    expect(new Set(pages).size).toBe(6);
  });

  it("busca no título e no resumo, não no corpo, tratando % como texto", async () => {
    const { repository, insert, slugs } = await setup();
    await insert("titulo", { title: "Comparando ORMs" });
    await insert("resumo", { summary: "Um orm leve" });
    await insert("corpo", { body: "cita orm de passagem" });
    await insert("porcento", { title: "100% coberto" });

    expect((await slugs({ q: "ORM" })).sort()).toEqual(["resumo", "titulo"]);
    expect(await repository.countArticles({ q: "ORM" })).toBe(2);
    expect(await slugs({ q: "%" })).toEqual(["porcento"]);
  });

  it("filtra por categoria, junto com a busca", async () => {
    const { insert, slugs } = await setup();
    await insert("guia-orm");
    await insert("decisao-orm", { category: "decisions" });
    await insert("decisao-auth", { category: "decisions" });

    expect(await slugs({ q: "orm", category: "decisions" })).toEqual([
      "decisao-orm",
    ]);
  });

  it.each([
    ["uma palavra", "oi", 1],
    ["200 palavras", "palavra ".repeat(200), 1],
    ["201 palavras, com quebras de linha", "palavra\n\n".repeat(201), 2],
    ["1000 palavras", ` ${"palavra ".repeat(1000)}`, 5],
  ])("tempo de leitura com %s: %#", async (_caso, body, minutes) => {
    const { repository, insert } = await setup();
    await insert("guia", { body });

    expect((await repository.listArticles({}, PAGE))[0].readingMinutes).toBe(
      minutes,
    );
    expect((await repository.findBySlug("guia"))?.readingMinutes).toBe(minutes);
  });
});
