import { describe, expect, it, vi } from "vitest";
import {
  ArticleIncompleteError,
  ArticleNotFoundError,
  ArticleSlugAlreadyExistsError,
  ArticleSlugLockedError,
  createArticle,
  deleteArticle,
  getArticle,
  listArticles,
  publishArticle,
  unpublishArticle,
  updateArticle,
  type ArticleRecord,
  type ArticlesRepository,
} from "./articles.service";

const author = { id: "ana", role: "author" as const };
const otherAuthor = { id: "bia", role: "author" as const };
const admin = { id: "root", role: "admin" as const };

const PUBLISHED_AT = new Date("2026-12-01T00:00:00Z");

const draft: ArticleRecord = {
  id: "article-1",
  authorId: "ana",
  title: "Guia de ORM",
  slug: "guia-de-orm",
  summary: "Resumo",
  category: "guides",
  body: "# Corpo",
  status: "draft",
  publishedAt: null,
  createdAt: new Date("2026-11-01T00:00:00Z"),
  updatedAt: new Date("2026-11-01T00:00:00Z"),
};
const published: ArticleRecord = {
  ...draft,
  status: "published",
  publishedAt: PUBLISHED_AT,
};
// já foi ao ar e voltou a rascunho
const unpublished: ArticleRecord = { ...draft, publishedAt: PUBLISHED_AT };

function uniqueViolation() {
  return Object.assign(new Error("duplicate key"), { code: "23505" });
}

function fakeRepository(
  article?: ArticleRecord,
  overrides: Partial<ArticlesRepository> = {},
): ArticlesRepository {
  return {
    findSlugsStartingWith: vi.fn().mockResolvedValue([]),
    insertArticle: vi.fn(async (data) => ({ ...draft, ...data })),
    findArticleById: vi.fn().mockResolvedValue(article),
    updateArticle: vi.fn(async (_id, data) =>
      article ? { ...article, ...data } : undefined,
    ),
    deleteArticle: vi.fn().mockResolvedValue(undefined),
    countArticles: vi.fn().mockResolvedValue(0),
    listArticles: vi.fn().mockResolvedValue([]),
    ...overrides,
  };
}

describe("createArticle", () => {
  const data = { title: "Guia de ORM", category: "guides" as const };

  it("cria com quem pediu como autor e slug gerado do título", async () => {
    const repository = fakeRepository();

    await createArticle(repository, { actor: author, data });

    expect(repository.insertArticle).toHaveBeenCalledWith({
      ...data,
      authorId: "ana",
      slug: "guia-de-orm",
    });
  });

  it("numera o slug gerado quando já existe", async () => {
    const repository = fakeRepository(undefined, {
      findSlugsStartingWith: vi.fn().mockResolvedValue(["guia-de-orm"]),
    });

    const article = await createArticle(repository, { actor: author, data });

    expect(article.slug).toBe("guia-de-orm-2");
  });

  it("na corrida pelo mesmo slug gerado, tenta de novo com o próximo número", async () => {
    const insertArticle = vi
      .fn()
      .mockRejectedValueOnce(uniqueViolation())
      .mockImplementationOnce(async (input) => ({ ...draft, ...input }));
    const repository = fakeRepository(undefined, {
      insertArticle,
      findSlugsStartingWith: vi
        .fn()
        .mockResolvedValueOnce([])
        .mockResolvedValueOnce(["guia-de-orm"]),
    });

    const article = await createArticle(repository, { actor: author, data });

    expect(article.slug).toBe("guia-de-orm-2");
    expect(insertArticle).toHaveBeenCalledTimes(2);
  });

  it("slug escolhido que já existe é erro, não vira outro slug", async () => {
    const insertArticle = vi.fn().mockRejectedValue(uniqueViolation());
    const repository = fakeRepository(undefined, { insertArticle });

    await expect(
      createArticle(repository, {
        actor: author,
        data: { ...data, slug: "meu-slug" },
      }),
    ).rejects.toThrow(ArticleSlugAlreadyExistsError);
    expect(insertArticle).toHaveBeenCalledTimes(1);
  });

  it("repassa erros que não são de slug repetido", async () => {
    const repository = fakeRepository(undefined, {
      insertArticle: vi.fn().mockRejectedValue(new Error("banco fora do ar")),
    });

    await expect(
      createArticle(repository, { actor: author, data }),
    ).rejects.toThrow("banco fora do ar");
  });
});

describe("listArticles", () => {
  it("autor só lista os próprios; admin lista os de todos", async () => {
    const repository = fakeRepository();

    await listArticles(repository, { actor: author, page: 1 });
    await listArticles(repository, { actor: admin, page: 1 });

    const filters = vi
      .mocked(repository.countArticles)
      .mock.calls.map(([filter]) => filter.authorId);
    expect(filters).toEqual(["ana", undefined]);
  });

  it("repassa busca e situação, e além da última página responde a última", async () => {
    const repository = fakeRepository(undefined, {
      countArticles: vi.fn().mockResolvedValue(15),
    });

    const result = await listArticles(repository, {
      actor: author,
      q: "orm",
      status: "draft",
      page: 9,
    });

    expect(result).toEqual({ items: [], total: 15, page: 2, pageSize: 10 });
    expect(repository.listArticles).toHaveBeenCalledWith(
      { authorId: "ana", q: "orm", status: "draft" },
      { limit: 10, offset: 10 },
    );
  });
});

describe("acesso a um artigo", () => {
  const actions: [
    string,
    (
      repository: ArticlesRepository,
      actor: typeof author | typeof admin,
    ) => Promise<unknown>,
  ][] = [
    ["abrir", (r, actor) => getArticle(r, { actor, articleId: "article-1" })],
    [
      "editar",
      (r, actor) =>
        updateArticle(r, {
          actor,
          articleId: "article-1",
          data: { title: "Novo" },
        }),
    ],
    [
      "publicar",
      (r, actor) => publishArticle(r, { actor, articleId: "article-1" }),
    ],
    [
      "despublicar",
      (r, actor) => unpublishArticle(r, { actor, articleId: "article-1" }),
    ],
    [
      "excluir",
      (r, actor) => deleteArticle(r, { actor, articleId: "article-1" }),
    ],
  ];

  describe.each(actions)("%s", (_nome, act) => {
    it("o dono e o admin conseguem", async () => {
      await expect(act(fakeRepository(draft), author)).resolves.not.toThrow();
      await expect(act(fakeRepository(draft), admin)).resolves.not.toThrow();
    });

    it("outro autor recebe 'não encontrado', igual a um artigo que não existe, e nada é gravado", async () => {
      for (const [article, actor] of [
        [draft, otherAuthor],
        [undefined, author],
      ] as const) {
        const repository = fakeRepository(article);

        await expect(act(repository, actor)).rejects.toThrow(
          ArticleNotFoundError,
        );
        expect(repository.updateArticle).not.toHaveBeenCalled();
        expect(repository.deleteArticle).not.toHaveBeenCalled();
      }
    });
  });

  it("a edição do admin não muda a autoria", async () => {
    const repository = fakeRepository(draft);

    const updated = await updateArticle(repository, {
      actor: admin,
      articleId: "article-1",
      data: { title: "Novo" },
    });

    expect(updated.authorId).toBe("ana");
    expect(repository.updateArticle).toHaveBeenCalledWith("article-1", {
      title: "Novo",
    });
  });
});

describe("updateArticle", () => {
  const update = (
    repository: ArticlesRepository,
    data: Parameters<typeof updateArticle>[1]["data"],
  ) =>
    updateArticle(repository, { actor: author, articleId: "article-1", data });

  it("mudar o título não muda o slug", async () => {
    const updated = await update(fakeRepository(draft), { title: "Outro" });

    expect(updated.slug).toBe("guia-de-orm");
  });

  it("muda o slug de um rascunho nunca publicado", async () => {
    const updated = await update(fakeRepository(draft), { slug: "novo-slug" });

    expect(updated.slug).toBe("novo-slug");
  });

  it.each([
    ["publicado", published],
    ["despublicado", unpublished],
  ])("não muda o slug de um artigo %s", async (_caso, article) => {
    await expect(
      update(fakeRepository(article), { slug: "novo-slug" }),
    ).rejects.toThrow(ArticleSlugLockedError);
    // o formulário reenvia todos os campos: o mesmo slug não é mudança
    await expect(
      update(fakeRepository(article), { slug: "guia-de-orm" }),
    ).resolves.toMatchObject({ slug: "guia-de-orm" });
  });

  it("slug já usado por outro artigo é erro", async () => {
    const repository = fakeRepository(draft, {
      updateArticle: vi.fn().mockRejectedValue(uniqueViolation()),
    });

    await expect(update(repository, { slug: "usado" })).rejects.toThrow(
      ArticleSlugAlreadyExistsError,
    );
  });

  it.each([{ summary: "" }, { body: " \n " }])(
    "publicado não aceita %j; rascunho aceita",
    async (data) => {
      await expect(update(fakeRepository(published), data)).rejects.toThrow(
        ArticleIncompleteError,
      );
      await expect(update(fakeRepository(draft), data)).resolves.toBeDefined();
    },
  );

  it("artigo excluído entre a leitura e a gravação é 'não encontrado'", async () => {
    const repository = fakeRepository(draft, {
      updateArticle: vi.fn().mockResolvedValue(undefined),
    });

    await expect(update(repository, { title: "Novo" })).rejects.toThrow(
      ArticleNotFoundError,
    );
  });
});

describe("publishArticle / unpublishArticle", () => {
  const NOW = new Date("2026-12-31T12:00:00Z");
  const input = { actor: author, articleId: "article-1" };

  it("a primeira publicação grava a data", async () => {
    const article = await publishArticle(fakeRepository(draft), input, NOW);

    expect(article).toMatchObject({ status: "published", publishedAt: NOW });
  });

  it("publicar de novo mantém a data original", async () => {
    for (const current of [unpublished, published]) {
      const article = await publishArticle(fakeRepository(current), input, NOW);

      expect(article).toMatchObject({
        status: "published",
        publishedAt: PUBLISHED_AT,
      });
    }
  });

  it.each([{ summary: "" }, { summary: "  " }, { body: "" }])(
    "não publica com %j",
    async (missing) => {
      const repository = fakeRepository({ ...draft, ...missing });

      await expect(publishArticle(repository, input, NOW)).rejects.toThrow(
        ArticleIncompleteError,
      );
      expect(repository.updateArticle).not.toHaveBeenCalled();
    },
  );

  it("despublicar volta a rascunho e guarda a data", async () => {
    const article = await unpublishArticle(fakeRepository(published), input);

    expect(article).toMatchObject({
      status: "draft",
      publishedAt: PUBLISHED_AT,
    });
  });
});

describe("publicar e esvaziar ao mesmo tempo", () => {
  // a leitura viu um artigo válido, mas outra requisição mudou a linha antes da
  // gravação e o CHECK do banco recusou
  const rejectedUpdate = vi
    .fn()
    .mockRejectedValue(
      Object.assign(new Error("check violation"), { code: "23514" }),
    );

  it("publicar um artigo que acabou de ficar sem corpo é 'incompleto'", async () => {
    await expect(
      publishArticle(fakeRepository(draft, { updateArticle: rejectedUpdate }), {
        actor: author,
        articleId: "article-1",
      }),
    ).rejects.toThrow(ArticleIncompleteError);
  });

  it("esvaziar um rascunho que acabou de ser publicado é 'incompleto'", async () => {
    await expect(
      updateArticle(fakeRepository(draft, { updateArticle: rejectedUpdate }), {
        actor: author,
        articleId: "article-1",
        data: { body: "" },
      }),
    ).rejects.toThrow(ArticleIncompleteError);
  });
});
