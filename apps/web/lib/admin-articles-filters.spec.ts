import { describe, expect, it } from "vitest";
import {
  DEFAULT_ADMIN_ARTICLES_FILTERS,
  hasActiveAdminArticlesFilters,
  parseAdminArticlesFilters,
  toAdminArticlesParams,
  toAdminArticlesSearchString,
} from "./admin-articles-filters";

const parse = (search: string) =>
  parseAdminArticlesFilters(new URLSearchParams(search));

describe("parseAdminArticlesFilters", () => {
  it("lê q, status e page da URL", () => {
    expect(parse("q=orm&status=draft&page=3")).toEqual({
      q: "orm",
      status: "draft",
      page: 3,
    });
  });

  it("sem parâmetros ou com valores inválidos devolve os padrões", () => {
    expect(DEFAULT_ADMIN_ARTICLES_FILTERS).toEqual({
      q: "",
      status: null,
      page: 1,
    });
    expect(parse("")).toEqual(DEFAULT_ADMIN_ARTICLES_FILTERS);
    expect(parse("status=arquivado&page=-2")).toEqual(
      DEFAULT_ADMIN_ARTICLES_FILTERS,
    );
    expect(parse("page=1.5")).toEqual(DEFAULT_ADMIN_ARTICLES_FILTERS);
  });
});

describe("toAdminArticlesSearchString", () => {
  it("escreve só o que difere do padrão; q vai como digitado", () => {
    expect(toAdminArticlesSearchString(DEFAULT_ADMIN_ARTICLES_FILTERS)).toBe(
      "",
    );
    expect(
      toAdminArticlesSearchString({ q: "orm ", status: "published", page: 2 }),
    ).toBe("q=orm+&status=published&page=2");
    expect(
      toAdminArticlesSearchString({
        ...DEFAULT_ADMIN_ARTICLES_FILTERS,
        q: "  ",
      }),
    ).toBe("");
  });
});

describe("hasActiveAdminArticlesFilters", () => {
  it("busca e status contam; página e busca só com espaços não", () => {
    const active = (changes: object) =>
      hasActiveAdminArticlesFilters({
        ...DEFAULT_ADMIN_ARTICLES_FILTERS,
        ...changes,
      });

    expect(active({ q: "x" })).toBe(true);
    expect(active({ status: "draft" })).toBe(true);
    expect(active({ page: 4 })).toBe(false);
    expect(active({ q: "  " })).toBe(false);
  });
});

describe("toAdminArticlesParams", () => {
  it("traduz pros parâmetros da API (q com trim, só os informados)", () => {
    expect(toAdminArticlesParams(DEFAULT_ADMIN_ARTICLES_FILTERS)).toEqual({
      page: 1,
    });
    expect(
      toAdminArticlesParams({ q: "  orm ", status: "draft", page: 2 }),
    ).toEqual({ q: "orm", status: "draft", page: 2 });
  });
});
