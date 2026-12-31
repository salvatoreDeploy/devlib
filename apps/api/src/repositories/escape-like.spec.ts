import { describe, expect, it } from "vitest";
import { escapeLike } from "./escape-like";

describe("escapeLike", () => {
  it("escapa %, _ e \\ pra serem buscados como texto", () => {
    expect(escapeLike("100%_a\\b")).toBe("100\\%\\_a\\\\b");
  });

  it("não muda texto comum", () => {
    expect(escapeLike("ana@example.com")).toBe("ana@example.com");
  });
});
