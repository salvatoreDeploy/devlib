import { describe, it, expect, vi } from "vitest";
import {
  createLibraryCompanionPackagesRepository,
  type DbClient,
} from "./library-companion-packages.repository";

const createdAt = new Date("2026-12-17T00:00:00Z");

function companionRow(position: number, packageName: string, dev = false) {
  return {
    id: `companion-${position}`,
    libraryId: "library-1",
    packageName,
    dev,
    position,
    createdAt,
  };
}

function fakeDbForSelectOrdered(rows: unknown[]) {
  const orderBy = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ orderBy });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });

  return { db: { select } as unknown as DbClient, where, orderBy };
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
    deleteWhere,
    insert,
    values,
    outerInsert,
    outerDelete,
  };
}

describe("createLibraryCompanionPackagesRepository", () => {
  describe("listLibraryCompanionPackages", () => {
    it("devolve os pacotes complementares da biblioteca ordenados por position", async () => {
      const rows = [companionRow(0, "pg"), companionRow(1, "drizzle-kit", true)];
      const { db, where, orderBy } = fakeDbForSelectOrdered(rows);

      const repository = createLibraryCompanionPackagesRepository(db);
      const result = await repository.listLibraryCompanionPackages("library-1");

      expect(result).toEqual(rows);
      expect(where).toHaveBeenCalledOnce();
      expect(orderBy).toHaveBeenCalledOnce();
    });
  });

  describe("replaceLibraryCompanionPackages", () => {
    it("numa transação apaga a lista atual e grava a nova com position = índice", async () => {
      const inserted = [
        companionRow(0, "pg"),
        companionRow(1, "drizzle-kit", true),
      ];
      const { db, transaction, deleteWhere, values, outerInsert, outerDelete } =
        fakeDbForTransaction(inserted);

      const repository = createLibraryCompanionPackagesRepository(db);
      const result = await repository.replaceLibraryCompanionPackages(
        "library-1",
        [
          { packageName: "pg", dev: false },
          { packageName: "drizzle-kit", dev: true },
        ],
      );

      expect(transaction).toHaveBeenCalledOnce();
      expect(deleteWhere).toHaveBeenCalledOnce();
      expect(values).toHaveBeenCalledWith([
        { libraryId: "library-1", packageName: "pg", dev: false, position: 0 },
        {
          libraryId: "library-1",
          packageName: "drizzle-kit",
          dev: true,
          position: 1,
        },
      ]);
      expect(outerInsert).not.toHaveBeenCalled();
      expect(outerDelete).not.toHaveBeenCalled();
      expect(result).toEqual(inserted);
    });

    it("devolve a lista gravada ordenada por position, mesmo se o banco devolver fora de ordem", async () => {
      const inserted = [companionRow(1, "b"), companionRow(0, "a")];
      const { db } = fakeDbForTransaction(inserted);

      const repository = createLibraryCompanionPackagesRepository(db);
      const result = await repository.replaceLibraryCompanionPackages(
        "library-1",
        [
          { packageName: "a", dev: false },
          { packageName: "b", dev: false },
        ],
      );

      expect(result.map((companion) => companion.position)).toEqual([0, 1]);
    });

    it("lista vazia só apaga (sem insert) e devolve []", async () => {
      const { db, deleteWhere, insert } = fakeDbForTransaction([]);

      const repository = createLibraryCompanionPackagesRepository(db);
      const result = await repository.replaceLibraryCompanionPackages(
        "library-1",
        [],
      );

      expect(deleteWhere).toHaveBeenCalledOnce();
      expect(insert).not.toHaveBeenCalled();
      expect(result).toEqual([]);
    });
  });
});
