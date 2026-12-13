import { describe, expect, it } from "vitest";
import {
  librarySnippetsSchema,
  snippetsChanged,
} from "./library-snippets-form";

function issues(input: unknown) {
  const result = librarySnippetsSchema.safeParse(input);
  return result.success
    ? []
    : result.error.issues.map((issue) => ({
        path: issue.path,
        message: issue.message,
      }));
}

describe("librarySnippetsSchema", () => {
  it("aceita a lista, tira os espaços das pontas do título e mantém o conteúdo como veio", () => {
    const result = librarySnippetsSchema.parse([
      { title: "  drizzle.config.ts ", content: "  dialect: 'postgresql',\n" },
    ]);

    expect(result).toEqual([
      { title: "drizzle.config.ts", content: "  dialect: 'postgresql',\n" },
    ]);
  });

  it("aceita lista vazia", () => {
    expect(librarySnippetsSchema.parse([])).toEqual([]);
  });

  it("título vazio: 'Dê um nome ao arquivo'", () => {
    expect(issues([{ title: "   ", content: "x" }])).toEqual([
      { path: [0, "title"], message: "Dê um nome ao arquivo" },
    ]);
  });

  it("título acima de 120 caracteres", () => {
    expect(issues([{ title: "a".repeat(121), content: "x" }])).toEqual([
      {
        path: [0, "title"],
        message: "O nome do arquivo deve ter no máximo 120 caracteres",
      },
    ]);
  });

  it("título repetido, sem diferenciar maiúsculas, marca a repetição", () => {
    expect(
      issues([
        { title: "drizzle.config.ts", content: "x" },
        { title: " Drizzle.Config.TS", content: "y" },
      ]),
    ).toEqual([
      { path: [1, "title"], message: "Já existe um arquivo com esse nome" },
    ]);
  });

  it("conteúdo só com espaços", () => {
    expect(issues([{ title: ".env", content: "  \n\t" }])).toEqual([
      {
        path: [0, "content"],
        message: "O conteúdo do arquivo não pode ficar vazio",
      },
    ]);
  });

  it("conteúdo acima de 10.000 caracteres", () => {
    expect(issues([{ title: ".env", content: "x".repeat(10_001) }])).toEqual([
      {
        path: [0, "content"],
        message: "O conteúdo do arquivo deve ter no máximo 10.000 caracteres",
      },
    ]);
  });

  it("mais de 10 arquivos", () => {
    const eleven = Array.from({ length: 11 }, (_, index) => ({
      title: `arquivo-${index}.ts`,
      content: "x",
    }));

    expect(issues(eleven)).toEqual([
      { path: [], message: "No máximo 10 arquivos" },
    ]);
  });
});

describe("snippetsChanged", () => {
  const saved = [
    { id: "s-1", title: "a.ts", content: "a", position: 0 },
    { id: "s-2", title: "b.ts", content: "b", position: 1 },
  ];

  it("mesma lista, na mesma ordem: sem mudança", () => {
    expect(
      snippetsChanged(saved, [
        { title: "a.ts", content: "a" },
        { title: "b.ts", content: "b" },
      ]),
    ).toBe(false);
  });

  it.each([
    ["um arquivo a menos", [{ title: "a.ts", content: "a" }]],
    [
      "título trocado",
      [
        { title: "a.ts", content: "a" },
        { title: "c.ts", content: "b" },
      ],
    ],
    [
      "conteúdo trocado",
      [
        { title: "a.ts", content: "a" },
        { title: "b.ts", content: "b2" },
      ],
    ],
    [
      "ordem trocada",
      [
        { title: "b.ts", content: "b" },
        { title: "a.ts", content: "a" },
      ],
    ],
  ])("%s: mudou", (_case, current) => {
    expect(snippetsChanged(saved, current)).toBe(true);
  });
});
