import { describe, it, expect, vi } from "vitest";
import {
  createLibrarySnippetsRepository,
  type DbClient,
} from "./library-snippets.repository";

const createdAt = new Date("2026-12-13T00:00:00Z");

function snippetRow(position: number, title: string, content: string) {
  return {
    id: `snippet-${position}`,
    libraryId: "library-1",
    title,
    content,
    position,
    createdAt,
  };
}

function fakeDbForSelectOrdered(rows: unknown[]) {
  const orderBy = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });

  return {
    db: { select } as unknown as DbClient,
    select,
    from,
    where,
    orderBy,
  };
}

// transação: o callback recebe um "tx" com delete/insert; o db de fora não
// deve ser usado pra escrever
function fakeDbForTransaction(insertedRows: unknown[]) {
  const deleteWhere = vi.fn().mockResolvedValue(undefined);
  const del = vi.fn().mockReturnValue({ where: deleteWhere });
  const returning = vi.fn().mockResolvedValue(insertedRows);
  const values = vi.fn().mockReturnValue({ returning });
  const insert = vi.fn().mockReturnValue({ values });
  const tx = { delete: del, insert };
  const transaction = vi.fn(async (fn: (t: typeof tx) => unknown) => fn(tx));
  const outerInsert = vi.fn();
  const outerDelete = vi.fn();

  return {
    db: {
      transaction,
      insert: outerInsert,
      delete: outerDelete,
    } as unknown as DbClient,
    transaction,
    del,
    deleteWhere,
    insert,
    values,
    outerInsert,
    outerDelete,
  };
}

describe("createLibrarySnippetsRepository", () => {
  describe("listLibrarySnippets", () => {
    it("devolve os snippets da biblioteca ordenados por position", async () => {
      const rows = [
        snippetRow(0, "drizzle.config.ts", "a"),
        snippetRow(1, "src/db/index.ts", "b"),
      ];
      const { db, orderBy } = fakeDbForSelectOrdered(rows);

      const repository = createLibrarySnippetsRepository(db);
      const result = await repository.listLibrarySnippets("library-1");

      expect(result).toEqual(rows);
      expect(orderBy).toHaveBeenCalledOnce();
    });
  });

  describe("replaceLibrarySnippets", () => {
    it("numa transação apaga os snippets atuais e grava a lista nova com position = índice", async () => {
      const inserted = [
        snippetRow(0, "drizzle.config.ts", "export default {};\n"),
        snippetRow(1, "src/db/index.ts", "  const db = drizzle();"),
      ];
      const {
        db,
        transaction,
        del,
        deleteWhere,
        values,
        outerInsert,
        outerDelete,
      } = fakeDbForTransaction(inserted);

      const repository = createLibrarySnippetsRepository(db);
      const result = await repository.replaceLibrarySnippets("library-1", [
        { title: "drizzle.config.ts", content: "export default {};\n" },
        { title: "src/db/index.ts", content: "  const db = drizzle();" },
      ]);

      expect(transaction).toHaveBeenCalledOnce();
      expect(del).toHaveBeenCalledOnce();
      expect(deleteWhere).toHaveBeenCalledOnce();
      expect(values).toHaveBeenCalledWith([
        {
          libraryId: "library-1",
          title: "drizzle.config.ts",
          content: "export default {};\n",
          position: 0,
        },
        {
          libraryId: "library-1",
          title: "src/db/index.ts",
          content: "  const db = drizzle();",
          position: 1,
        },
      ]);
      expect(outerInsert).not.toHaveBeenCalled();
      expect(outerDelete).not.toHaveBeenCalled();
      expect(result).toEqual(inserted);
    });

    it("devolve a lista gravada ordenada por position, mesmo se o banco devolver fora de ordem", async () => {
      const inserted = [snippetRow(1, "b.ts", "b"), snippetRow(0, "a.ts", "a")];
      const { db } = fakeDbForTransaction(inserted);

      const repository = createLibrarySnippetsRepository(db);
      const result = await repository.replaceLibrarySnippets("library-1", [
        { title: "a.ts", content: "a" },
        { title: "b.ts", content: "b" },
      ]);

      expect(result.map((snippet) => snippet.position)).toEqual([0, 1]);
    });

    it("lista vazia só apaga (sem insert) e devolve []", async () => {
      const { db, deleteWhere, insert } = fakeDbForTransaction([]);

      const repository = createLibrarySnippetsRepository(db);
      const result = await repository.replaceLibrarySnippets("library-1", []);

      expect(deleteWhere).toHaveBeenCalledOnce();
      expect(insert).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });
});
