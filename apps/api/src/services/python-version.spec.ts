import { describe, expect, it } from "vitest";
import { minimumPythonMajor, pythonMajor } from "./python-version";

describe("pythonMajor", () => {
  it.each([
    ["5", 5],
    ["5.2", 5],
    ["2.32.3", 2],
    ["2024.08.30", 2024],
    ["0.9.1", 0],
    ["v5.2", 5],
    ["5.0a1", 5],
    ["5.0rc1", 5],
    ["5.0.dev3", 5],
    ["5.1.post1", 5],
    ["2.4.0+cu118", 2],
    ["1.2.3.4.5", 1],
    [" 5.2 ", 5],
  ])("lê a major de %j", (version, major) => {
    expect(pythonMajor(version)).toBe(major);
  });

  it.each(["", "latest", "abc", "5.x", "^5.2", "5.2 6.0"])(
    "é null quando não é uma versão do Python (%j)",
    (version) => {
      expect(pythonMajor(version)).toBeNull();
    },
  );

  it("é null com epoch: a major sozinha não é comparável", () => {
    expect(pythonMajor("1!2.0")).toBeNull();
  });
});

describe("minimumPythonMajor", () => {
  it.each([
    ["4.2", 4],
    ["==4.2.1", 4],
    ["===4.2.1", 4],
    ["==4.*", 4],
    ["==4.2.*", 4],
    ["~=4.2", 4],
    [">=4.2", 4],
    [">=4.2,<5", 4],
    ["<5,>=4.2", 4],
    [" >= 4.2 , < 5 ", 4],
    [">=4.2,!=4.2.3", 4],
    ["==5.0rc1", 5],
  ])("lê o limite inferior de %j", (specifier, major) => {
    expect(minimumPythonMajor(specifier)).toBe(major);
  });

  it("'>4' continua na major 4 (aceita 4.1), diferente do semver", () => {
    expect(minimumPythonMajor(">4")).toBe(4);
  });

  it("com vários limites inferiores, vale o maior", () => {
    expect(minimumPythonMajor(">=3.2,>=5.0")).toBe(5);
  });

  it.each(["<5", "<=4.2", "!=4.1", "!=4.*,<6"])(
    "é null sem limite inferior (%j)",
    (specifier) => {
      expect(minimumPythonMajor(specifier)).toBeNull();
    },
  );

  it.each([
    "",
    ",",
    "*",
    "latest",
    "^4.2",
    "~4.2",
    ">=4.*",
    ">=4.2 <5",
    ">=4.2,abc",
    ">=1!2.0",
    "git+https://github.com/django/django.git",
  ])("é null quando não é interpretável (%j)", (specifier) => {
    expect(minimumPythonMajor(specifier)).toBeNull();
  });
});
