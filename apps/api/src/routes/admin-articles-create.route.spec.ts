import { describe, expect, it, vi } from "vitest";
import {
  buildArticlesApp,
  draftJson,
  itRequiresAuthorOrAdmin,
  uniqueViolation,
} from "../../test/admin-articles";

const URL = "/admin/articles";
const valid = { title: "Guia de ORM", category: "guides" };

describe("POST /admin/articles", () => {
  it("retorna 201 com o rascunho, com quem pediu como autor e slug do título", async () => {
    const { request, articlesRepository } = buildArticlesApp();

    const response = await request("POST", URL, {
      ...valid,
      title: "  Guia de ORM  ",
    });

    expect(response.statusCode).toBe(201);
    expect(response.json()).toEqual({ ...draftJson, summary: "", body: "" });
    expect(articlesRepository.insertArticle).toHaveBeenCalledWith({
      ...valid,
      authorId: "ana",
      slug: "guia-de-orm",
    });
  });

  it("aceita slug, resumo e corpo, guardando o corpo como veio", async () => {
    const { request, articlesRepository } = buildArticlesApp();
    const data = {
      ...valid,
      slug: "meu-guia",
      summary: "Resumo",
      body: "\n  código indentado\n",
    };

    const response = await request("POST", URL, data);

    expect(response.statusCode).toBe(201);
    expect(articlesRepository.insertArticle).toHaveBeenCalledWith({
      ...data,
      authorId: "ana",
    });
  });

  it("ignora autor, situação e data de publicação enviados", async () => {
    const { request, articlesRepository } = buildArticlesApp();

    await request("POST", URL, {
      ...valid,
      authorId: "bia",
      status: "published",
      publishedAt: "2020-01-01T00:00:00.000Z",
    });

    expect(articlesRepository.insertArticle).toHaveBeenCalledWith({
      ...valid,
      authorId: "ana",
      slug: "guia-de-orm",
    });
  });

  it("retorna 409 quando o slug escolhido já existe", async () => {
    const { request } = buildArticlesApp({
      overrides: {
        insertArticle: vi.fn().mockRejectedValue(uniqueViolation()),
      },
    });

    const response = await request("POST", URL, { ...valid, slug: "usado" });

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toContain("usado");
  });

  it.each([
    ["sem título", { category: "guides" }],
    ["título só com espaços", { ...valid, title: "   " }],
    ["título com mais de 200 caracteres", { ...valid, title: "a".repeat(201) }],
    ["sem categoria", { title: "Guia" }],
    ["categoria desconhecida", { ...valid, category: "receitas" }],
    ["slug com maiúscula e espaço", { ...valid, slug: "Meu Guia" }],
    ["slug vazio", { ...valid, slug: "" }],
    ["slug com mais de 100 caracteres", { ...valid, slug: "a".repeat(101) }],
    [
      "resumo com mais de 300 caracteres",
      { ...valid, summary: "a".repeat(301) },
    ],
    [
      "corpo com mais de 100 mil caracteres",
      { ...valid, body: "a".repeat(100_001) },
    ],
  ])("retorna 400 com %s, sem gravar", async (_caso, payload) => {
    const { request, articlesRepository } = buildArticlesApp();

    const response = await request("POST", URL, payload);

    expect(response.statusCode).toBe(400);
    expect(articlesRepository.insertArticle).not.toHaveBeenCalled();
  });

  it("aceita os textos no limite", async () => {
    const { request } = buildArticlesApp();

    const response = await request("POST", URL, {
      title: "a".repeat(200),
      category: "guides",
      slug: "a".repeat(100),
      summary: "a".repeat(300),
      // 3 bytes por caractere: o limite do corpo não pode esbarrar no da requisição
      body: "€".repeat(100_000),
    });

    expect(response.statusCode).toBe(201);
  });

  itRequiresAuthorOrAdmin("POST", URL, valid);
});
