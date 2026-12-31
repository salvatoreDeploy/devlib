import { describe, expect, it } from "vitest";
import { isValidSlug, nextAvailableSlug, slugify } from "./slug";

describe("slugify", () => {
  it.each([
    ["Olá, Mundo!", "ola-mundo"],
    [
      "Prisma, Drizzle ou SQL direto: como comparar ORMs",
      "prisma-drizzle-ou-sql-direto-como-comparar-orms",
    ],
    ["  --Versão 2.0 & além--  ", "versao-2-0-alem"],
    ["AÇÃO_já", "acao-ja"],
  ])("%j vira %j", (title, slug) => {
    expect(slugify(title)).toBe(slug);
  });

  it("título sem letra nem número vira 'artigo'", () => {
    expect(slugify("???")).toBe("artigo");
    expect(slugify("日本語")).toBe("artigo");
  });

  it("corta em 80 caracteres sem terminar em hífen", () => {
    const slug = slugify(`${"a".repeat(79)} fim do título`);

    expect(slug).toBe("a".repeat(79));
  });
});

describe("nextAvailableSlug", () => {
  it("devolve o próprio slug quando está livre", () => {
    expect(nextAvailableSlug("guia", [])).toBe("guia");
    expect(nextAvailableSlug("guia", ["guia-de-orm"])).toBe("guia");
  });

  it("usa o primeiro número livre a partir de 2", () => {
    expect(nextAvailableSlug("guia", ["guia"])).toBe("guia-2");
    expect(nextAvailableSlug("guia", ["guia", "guia-2", "guia-4"])).toBe(
      "guia-3",
    );
  });
});

describe("isValidSlug", () => {
  it.each(["guia", "guia-2", "versao-2-0"])("aceita %j", (slug) => {
    expect(isValidSlug(slug)).toBe(true);
  });

  it.each([
    "",
    "Guia",
    "guia-",
    "-guia",
    "a--b",
    "olá",
    "a/b",
    "a b",
    "a".repeat(101),
  ])("recusa %j", (slug) => {
    expect(isValidSlug(slug)).toBe(false);
  });
});
