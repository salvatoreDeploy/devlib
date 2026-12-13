import { describe, it, expect, vi } from "vitest";
import { LibraryNotFoundError } from "./libraries.service";
import {
  listLibrarySnippets,
  replaceLibrarySnippets,
  type LibrarySnippetsRepository,
} from "./library-snippets.service";

const library = {
  id: "library-1",
  name: "drizzle-orm",
  categoryId: null,
  notes: null,
  createdAt: new Date("2026-09-03T00:00:00Z"),
  updatedAt: new Date("2026-09-03T00:00:00Z"),
};

const snippet = {
  id: "snippet-1",
  libraryId: "library-1",
  title: "drizzle.config.ts",
  content: "export default {};\n",
  position: 0,
  createdAt: new Date("2026-12-13T00:00:00Z"),
};

function fakeRepository(
  overrides: Partial<LibrarySnippetsRepository> = {},
): LibrarySnippetsRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(library),
    listLibrarySnippets: vi.fn().mockResolvedValue([snippet]),
    replaceLibrarySnippets: vi.fn().mockResolvedValue([snippet]),
    ...overrides,
  };
}

describe("listLibrarySnippets", () => {
  it("devolve os snippets da biblioteca", async () => {
    const repository = fakeRepository();

    const result = await listLibrarySnippets(repository, "library-1");

    expect(result).toEqual([snippet]);
    expect(repository.listLibrarySnippets).toHaveBeenCalledWith("library-1");
  });

  it("lança LibraryNotFoundError quando a biblioteca não existe", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      listLibrarySnippets(repository, "library-x"),
    ).rejects.toBeInstanceOf(LibraryNotFoundError);
    expect(repository.listLibrarySnippets).not.toHaveBeenCalled();
  });
});

describe("replaceLibrarySnippets", () => {
  it("repassa a lista na ordem recebida e devolve o que foi gravado", async () => {
    const repository = fakeRepository();
    const input = [
      { title: "drizzle.config.ts", content: "export default {};\n" },
      { title: "src/db/index.ts", content: "  const db = drizzle();" },
    ];

    const result = await replaceLibrarySnippets(repository, "library-1", input);

    expect(result).toEqual([snippet]);
    expect(repository.replaceLibrarySnippets).toHaveBeenCalledWith(
      "library-1",
      input,
    );
  });

  it("lança LibraryNotFoundError quando a biblioteca não existe, sem gravar", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      replaceLibrarySnippets(repository, "library-x", []),
    ).rejects.toBeInstanceOf(LibraryNotFoundError);
    expect(repository.replaceLibrarySnippets).not.toHaveBeenCalled();
  });
});
