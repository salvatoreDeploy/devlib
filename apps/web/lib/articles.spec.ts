import { describe, expect, it } from "vitest";
import {
  ARTICLE_STATUSES,
  articleCategoryLabel,
  articleStatusLabel,
  formatArticleDate,
} from "./articles";

describe("articleCategoryLabel", () => {
  it.each([
    ["decisions", "Decisões técnicas"],
    ["versioning", "Versionamento"],
    ["security", "Segurança"],
    ["guides", "Guias práticos"],
    ["open_source", "Open source"],
  ] as const)("%s aparece como %s", (category, label) => {
    expect(articleCategoryLabel(category)).toBe(label);
  });
});

describe("articleStatusLabel", () => {
  it("dá o nome de cada status", () => {
    expect(ARTICLE_STATUSES.map(articleStatusLabel)).toEqual([
      "Rascunho",
      "Publicado",
    ]);
  });
});

describe("formatArticleDate", () => {
  // sem "Z": horário local, pra não depender do fuso de quem roda
  const now = new Date("2026-09-12T10:00:00");

  it('mostra "hoje" pra qualquer hora do dia atual', () => {
    expect(formatArticleDate("2026-09-12T00:05:00", now)).toBe("hoje");
    expect(formatArticleDate("2026-09-12T09:59:00", now)).toBe("hoje");
  });

  it("ontem já aparece com a data, mesmo com menos de 24 horas", () => {
    expect(formatArticleDate("2026-09-11T23:50:00", now)).toBe("11 set 2026");
  });

  it("mostra dia sem zero à esquerda, mês abreviado e ano", () => {
    expect(formatArticleDate("2026-02-03T12:00:00", now)).toBe("3 fev 2026");
    expect(formatArticleDate("2025-12-31T12:00:00", now)).toBe("31 dez 2025");
  });
});
