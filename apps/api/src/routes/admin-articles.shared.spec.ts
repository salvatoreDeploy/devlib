import { describe, expect, it } from "vitest";
import {
  ArticleIncompleteError,
  ArticleNotFoundError,
  ArticleSlugAlreadyExistsError,
  ArticleSlugLockedError,
} from "../services/articles.service";
import { articleErrorStatus } from "./admin-articles.shared";

describe("articleErrorStatus", () => {
  it.each([
    [new ArticleNotFoundError(), 404],
    [new ArticleSlugAlreadyExistsError("guia"), 409],
    [new ArticleSlugLockedError(), 409],
    [new ArticleIncompleteError(), 409],
  ])("%s vira %i", (error, status) => {
    expect(articleErrorStatus(error)).toBe(status);
  });

  it("relança o que não é erro de artigo, pro error handler global", () => {
    const error = new Error("conexão perdida");

    expect(() => articleErrorStatus(error)).toThrow(error);
  });
});
