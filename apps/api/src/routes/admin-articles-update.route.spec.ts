import { describe, expect, it, vi } from "vitest";
import {
  buildArticlesApp,
  draft,
  draftJson,
  itOnlyReachesOwnArticles,
  itRequiresAuthorOrAdmin,
  published,
  uniqueViolation,
} from "../../test/admin-articles";

const URL = "/admin/articles/article-1";
const valid = { title: "Título novo" };

describe("PATCH /admin/articles/:id", () => {
  it("retorna 200 com o artigo editado, gravando só o que foi enviado", async () => {
    const { request, articlesRepository } = buildArticlesApp({
      article: draft,
    });

    const response = await request("PATCH", URL, valid);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ ...draftJson, ...valid });
    expect(articlesRepository.updateArticle).toHaveBeenCalledWith(
      "article-1",
      valid,
    );
  });

  it("permite esvaziar resumo e corpo de um rascunho", async () => {
    const { request } = buildArticlesApp({ article: draft });

    const response = await request("PATCH", URL, { summary: "", body: "" });

    expect(response.statusCode).toBe(200);
  });

  it("não publica nem troca o autor: status, publishedAt e authorId são ignorados", async () => {
    const { request, articlesRepository } = buildArticlesApp({
      article: draft,
    });

    await request("PATCH", URL, {
      ...valid,
      status: "published",
      publishedAt: "2020-01-01T00:00:00.000Z",
      authorId: "bia",
    });

    expect(articlesRepository.updateArticle).toHaveBeenCalledWith(
      "article-1",
      valid,
    );
  });

  it.each([
    ["sem nenhum campo", {}],
    ["só com campo que não se edita", { status: "published" }],
    ["título vazio", { title: " " }],
    ["título com mais de 200 caracteres", { title: "a".repeat(201) }],
    ["categoria desconhecida", { category: "receitas" }],
    ["slug inválido", { slug: "Meu Guia" }],
    ["resumo com mais de 300 caracteres", { summary: "a".repeat(301) }],
    ["corpo com mais de 100 mil caracteres", { body: "a".repeat(100_001) }],
  ])("retorna 400 com %s, sem gravar", async (_caso, payload) => {
    const { request, articlesRepository } = buildArticlesApp({
      article: draft,
    });

    const response = await request("PATCH", URL, payload);

    expect(response.statusCode).toBe(400);
    expect(articlesRepository.updateArticle).not.toHaveBeenCalled();
  });

  it("retorna 409 ao mudar o slug depois da primeira publicação", async () => {
    const { request } = buildArticlesApp({ article: published });

    const response = await request("PATCH", URL, { slug: "outro" });

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatch(/primeira publicação/);
  });

  it("retorna 409 ao esvaziar o corpo de um artigo publicado", async () => {
    const { request } = buildArticlesApp({ article: published });

    const response = await request("PATCH", URL, { body: "" });

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatch(/resumo e corpo/);
  });

  it("retorna 409 quando o slug já é de outro artigo", async () => {
    const { request } = buildArticlesApp({
      article: draft,
      overrides: {
        updateArticle: vi.fn().mockRejectedValue(uniqueViolation()),
      },
    });

    const response = await request("PATCH", URL, { slug: "usado" });

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toContain("usado");
  });

  itOnlyReachesOwnArticles("PATCH", URL, valid);
  itRequiresAuthorOrAdmin("PATCH", URL, valid);
});
