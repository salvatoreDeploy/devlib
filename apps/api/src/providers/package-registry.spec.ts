import { describe, expect, it } from "vitest";
import { httpUrl, nonEmptyString } from "./package-registry";

describe("nonEmptyString", () => {
  it("devolve o texto sem espaços nas pontas, ou null pro que não é texto útil", () => {
    expect(nonEmptyString("  MIT ")).toBe("MIT");
    for (const value of ["", "   ", null, undefined, 1, {}]) {
      expect(nonEmptyString(value)).toBeNull();
    }
  });
});

describe("httpUrl", () => {
  it.each(["https://a.test/", "http://a.test/x"])("aceita %s", (url) => {
    expect(httpUrl(url)).toBe(url);
  });

  it.each([null, "", "nao é url", "javascript:alert(1)", "file:///etc/passwd"])(
    "descarta %s",
    (url) => expect(httpUrl(url)).toBeNull(),
  );
});
