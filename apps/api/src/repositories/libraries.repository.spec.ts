import { describe, it, expect, vi } from "vitest";
import {
  createLibrariesRepository,
  type DbClient,
} from "./libraries.repository";

function fakeDbForSelectAll(rows: unknown[]) {
  const from = vi.fn().mockResolvedValue(rows);
  const select = vi.fn().mockReturnValue({ from });

  return { db: { select } as unknown as DbClient, select, from };
}

function fakeDbForSelectWithLimit(rows: unknown[]) {
  const limit = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ limit });
  const from = vi.fn().mockReturnValue({ where });
  const select = vi.fn().mockReturnValue({ from });

  return { db: { select } as unknown as DbClient, select, from, where, limit };
}

function fakeDbForInsert(row: unknown) {
  const returning = vi.fn().mockResolvedValue([row]);
  const values = vi.fn().mockReturnValue({ returning });
  const insert = vi.fn().mockReturnValue({ values });

  return { db: { insert } as unknown as DbClient, insert, values, returning };
}

function fakeDbForUpdate(rows: unknown[]) {
  const returning = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ returning });
  const set = vi.fn().mockReturnValue({ where });
  const update = vi.fn().mockReturnValue({ set });

  return {
    db: { update } as unknown as DbClient,
    update,
    set,
    where,
    returning,
  };
}

function fakeDbForDelete() {
  const where = vi.fn().mockResolvedValue(undefined);
  const del = vi.fn().mockReturnValue({ where });

  return { db: { delete: del } as unknown as DbClient, delete: del, where };
}

function fakeDbForSelectJoinWhere(rows: unknown[]) {
  const where = vi.fn().mockResolvedValue(rows);
  const innerJoin = vi.fn().mockReturnValue({ where });
  const from = vi.fn().mockReturnValue({ innerJoin });
  const select = vi.fn().mockReturnValue({ from });

  return {
    db: { select } as unknown as DbClient,
    select,
    from,
    innerJoin,
    where,
  };
}

const library = {
  id: "library-1",
  name: "drizzle-orm",
  categoryId: "category-1",
  notes: "ORM leve, migrations explícitas",
  createdAt: new Date("2026-09-03T00:00:00Z"),
  updatedAt: new Date("2026-09-03T00:00:00Z"),
};

describe("createLibrariesRepository", () => {
  describe("insertLibrary", () => {
    it("insere e retorna a biblioteca criada, com categoryId/notes nulos quando omitidos", async () => {
      const { db, values } = fakeDbForInsert(library);

      const repository = createLibrariesRepository(db);
      const result = await repository.insertLibrary({ name: "drizzle-orm" });

      expect(result).toEqual(library);
      expect(values).toHaveBeenCalledWith({
        name: "drizzle-orm",
        categoryId: null,
        notes: null,
      });
    });

    it("insere com categoryId e notes informados", async () => {
      const { db, values } = fakeDbForInsert(library);

      const repository = createLibrariesRepository(db);
      await repository.insertLibrary({
        name: "drizzle-orm",
        categoryId: "category-1",
        notes: "ORM leve, migrations explícitas",
      });

      expect(values).toHaveBeenCalledWith({
        name: "drizzle-orm",
        categoryId: "category-1",
        notes: "ORM leve, migrations explícitas",
      });
    });

    it("insere já vinculada ao pacote quando ecosystem + packageName vêm (importação)", async () => {
      const { db, values } = fakeDbForInsert(library);

      const repository = createLibrariesRepository(db);
      await repository.insertLibrary({
        name: "drizzle-orm",
        ecosystem: "npm",
        packageName: "drizzle-orm",
      });

      expect(values).toHaveBeenCalledWith({
        name: "drizzle-orm",
        categoryId: null,
        notes: null,
        ecosystem: "npm",
        packageName: "drizzle-orm",
      });
    });
  });

  describe("findLibraries", () => {
    it("retorna todas as bibliotecas do catálogo", async () => {
      const { db, select } = fakeDbForSelectAll([library]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibraries();

      expect(result).toEqual([library]);
      expect(select).toHaveBeenCalledOnce();
    });

    it("retorna array vazio quando não há bibliotecas", async () => {
      const { db } = fakeDbForSelectAll([]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibraries();

      expect(result).toEqual([]);
    });
  });

  describe("findLibraryById", () => {
    it("retorna a biblioteca quando o id existe", async () => {
      const { db } = fakeDbForSelectWithLimit([library]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibraryById("library-1");

      expect(result).toEqual(library);
    });

    it("retorna undefined quando o id não existe", async () => {
      const { db } = fakeDbForSelectWithLimit([]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibraryById("library-inexistente");

      expect(result).toBeUndefined();
    });
  });

  describe("findLibraryByName", () => {
    it("retorna a biblioteca quando já existe uma com esse nome", async () => {
      const { db } = fakeDbForSelectWithLimit([library]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibraryByName("drizzle-orm");

      expect(result).toEqual(library);
    });

    it("retorna undefined quando não há biblioteca com esse nome", async () => {
      const { db } = fakeDbForSelectWithLimit([]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibraryByName("inexistente");

      expect(result).toBeUndefined();
    });
  });

  describe("findLibrariesByNames", () => {
    function fakeDbForSelectWhere(rows: unknown[]) {
      const where = vi.fn().mockResolvedValue(rows);
      const from = vi.fn().mockReturnValue({ where });
      const select = vi.fn().mockReturnValue({ from });

      return { db: { select } as unknown as DbClient, select, where };
    }

    it("retorna as bibliotecas do catálogo com os nomes informados numa query só", async () => {
      const { db, select, where } = fakeDbForSelectWhere([library]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibrariesByNames([
        "drizzle-orm",
        "inexistente",
      ]);

      expect(result).toEqual([library]);
      expect(select).toHaveBeenCalledOnce();
      expect(where).toHaveBeenCalledOnce();
    });

    it("com lista vazia devolve [] sem consultar o banco", async () => {
      const { db, select } = fakeDbForSelectWhere([]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibrariesByNames([]);

      expect(result).toEqual([]);
      expect(select).not.toHaveBeenCalled();
    });
  });

  describe("findLibrariesByPackages", () => {
    function fakeDbForSelectWhere(rows: unknown[]) {
      const where = vi.fn().mockResolvedValue(rows);
      const from = vi.fn().mockReturnValue({ where });
      const select = vi.fn().mockReturnValue({ from });

      return { db: { select } as unknown as DbClient, select, where };
    }

    it("retorna as bibliotecas vinculadas a algum dos pacotes do ecossistema numa query só", async () => {
      const linked = {
        ...library,
        ecosystem: "npm",
        packageName: "drizzle-orm",
      };
      const { db, select, where } = fakeDbForSelectWhere([linked]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibrariesByPackages("npm", [
        "drizzle-orm",
        "zod",
      ]);

      expect(result).toEqual([linked]);
      expect(select).toHaveBeenCalledOnce();
      expect(where).toHaveBeenCalledOnce();
    });

    it("com lista vazia devolve [] sem consultar o banco", async () => {
      const { db, select } = fakeDbForSelectWhere([]);

      const repository = createLibrariesRepository(db);

      expect(await repository.findLibrariesByPackages("npm", [])).toEqual([]);
      expect(select).not.toHaveBeenCalled();
    });
  });

  describe("findLibraryByPackage", () => {
    it("busca a biblioteca vinculada a um pacote (ecosystem + nome)", async () => {
      const { db, where } = fakeDbForSelectWithLimit([library]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibraryByPackage(
        "npm",
        "drizzle-orm",
      );

      expect(result).toEqual(library);
      expect(where).toHaveBeenCalledOnce();
    });

    it("retorna undefined quando nenhuma biblioteca está vinculada ao pacote", async () => {
      const { db } = fakeDbForSelectWithLimit([]);

      const repository = createLibrariesRepository(db);

      expect(
        await repository.findLibraryByPackage("npm", "nada"),
      ).toBeUndefined();
    });
  });

  describe("updateLibraryPackage", () => {
    const packageData = {
      ecosystem: "npm",
      packageName: "drizzle-orm",
      latestVersion: "0.45.2",
      deprecated: null,
      packageDescription: "ORM",
      license: "Apache-2.0",
      homepageUrl: "https://orm.drizzle.team",
      repositoryUrl: "https://github.com/drizzle-team/drizzle-orm",
      packageCheckedAt: new Date("2026-12-01T00:00:00Z"),
    };

    it("grava as colunas do pacote e mexe em updatedAt quando pedido (vincular/desvincular)", async () => {
      const { db, set } = fakeDbForUpdate([{ ...library, ...packageData }]);

      const repository = createLibrariesRepository(db);
      const result = await repository.updateLibraryPackage(
        "library-1",
        packageData,
        { touchUpdatedAt: true },
      );

      expect(result).toMatchObject(packageData);
      expect(set).toHaveBeenCalledWith({
        ...packageData,
        updatedAt: expect.any(Date),
      });
    });

    it("sem touchUpdatedAt (verificar) não mexe em updatedAt", async () => {
      const { db, set } = fakeDbForUpdate([{ ...library, ...packageData }]);

      const repository = createLibrariesRepository(db);
      await repository.updateLibraryPackage("library-1", packageData, {
        touchUpdatedAt: false,
      });

      expect(set).toHaveBeenCalledWith(packageData);
    });

    it("retorna undefined quando a biblioteca não existe", async () => {
      const { db } = fakeDbForUpdate([]);

      const repository = createLibrariesRepository(db);

      expect(
        await repository.updateLibraryPackage("x", packageData, {
          touchUpdatedAt: true,
        }),
      ).toBeUndefined();
    });
  });

  describe("unlinkLibraryPackage", () => {
    const unlinked = {
      ecosystem: null,
      packageName: null,
      latestVersion: null,
      deprecated: null,
      packageDescription: null,
      license: null,
      homepageUrl: null,
      repositoryUrl: null,
      packageCheckedAt: null,
      // os peers sugeridos também são metadado do pacote
      peerDependencies: null,
    };

    // transação: apaga os complementares e limpa as colunas do pacote no
    // mesmo tx — o db de fora não deve ser usado pra escrever
    function fakeDbForUnlinkTransaction(rows: unknown[]) {
      const deleteWhere = vi.fn().mockResolvedValue(undefined);
      const del = vi.fn().mockReturnValue({ where: deleteWhere });
      const returning = vi.fn().mockResolvedValue(rows);
      const updateWhere = vi.fn().mockReturnValue({ returning });
      const set = vi.fn().mockReturnValue({ where: updateWhere });
      const update = vi.fn().mockReturnValue({ set });
      const tx = { delete: del, update };
      const transaction = vi.fn(async (fn: (t: typeof tx) => unknown) =>
        fn(tx),
      );
      const outerDelete = vi.fn();
      const outerUpdate = vi.fn();

      return {
        db: {
          transaction,
          delete: outerDelete,
          update: outerUpdate,
        } as unknown as DbClient,
        transaction,
        deleteWhere,
        set,
        outerDelete,
        outerUpdate,
      };
    }

    it("numa transação apaga os pacotes complementares e limpa o vínculo, mexendo em updatedAt", async () => {
      const { db, transaction, deleteWhere, set, outerDelete, outerUpdate } =
        fakeDbForUnlinkTransaction([{ ...library, ...unlinked }]);

      const repository = createLibrariesRepository(db);
      const result = await repository.unlinkLibraryPackage("library-1");

      expect(transaction).toHaveBeenCalledOnce();
      expect(deleteWhere).toHaveBeenCalledOnce();
      expect(set).toHaveBeenCalledWith({
        ...unlinked,
        updatedAt: expect.any(Date),
      });
      expect(outerDelete).not.toHaveBeenCalled();
      expect(outerUpdate).not.toHaveBeenCalled();
      expect(result).toEqual({ ...library, ...unlinked });
    });

    it("updateLibraryPackage com clearCompanionPackages apaga os complementares e grava na mesma transação", async () => {
      const data = { ...unlinked, ecosystem: "pypi", packageName: "django" };
      const { db, transaction, deleteWhere, set, outerDelete, outerUpdate } =
        fakeDbForUnlinkTransaction([{ ...library, ...data }]);

      const repository = createLibrariesRepository(db);
      const result = await repository.updateLibraryPackage("library-1", data, {
        touchUpdatedAt: true,
        clearCompanionPackages: true,
      });

      expect(transaction).toHaveBeenCalledOnce();
      expect(deleteWhere).toHaveBeenCalledOnce();
      expect(set).toHaveBeenCalledWith({
        ...data,
        updatedAt: expect.any(Date),
      });
      expect(outerDelete).not.toHaveBeenCalled();
      expect(outerUpdate).not.toHaveBeenCalled();
      expect(result).toEqual({ ...library, ...data });
    });

    it("retorna undefined quando a biblioteca não existe", async () => {
      const { db } = fakeDbForUnlinkTransaction([]);

      const repository = createLibrariesRepository(db);

      expect(await repository.unlinkLibraryPackage("x")).toBeUndefined();
    });
  });

  describe("updateLibrary", () => {
    it("atualiza os campos informados e retorna a biblioteca atualizada", async () => {
      const updated = { ...library, notes: "nota atualizada" };
      const { db, set, where } = fakeDbForUpdate([updated]);

      const repository = createLibrariesRepository(db);
      const result = await repository.updateLibrary("library-1", {
        notes: "nota atualizada",
      });

      expect(result).toEqual(updated);
      expect(set).toHaveBeenCalledWith(
        expect.objectContaining({
          notes: "nota atualizada",
          updatedAt: expect.any(Date),
        }),
      );
      expect(where).toHaveBeenCalledOnce();
    });

    it("retorna undefined quando o id não existe", async () => {
      const { db } = fakeDbForUpdate([]);

      const repository = createLibrariesRepository(db);
      const result = await repository.updateLibrary("library-inexistente", {
        notes: "nota atualizada",
      });

      expect(result).toBeUndefined();
    });
  });

  describe("deleteLibrary", () => {
    it("exclui a biblioteca pelo id", async () => {
      const { db, delete: del, where } = fakeDbForDelete();

      const repository = createLibrariesRepository(db);
      await repository.deleteLibrary("library-1");

      expect(del).toHaveBeenCalledOnce();
      expect(where).toHaveBeenCalledOnce();
    });
  });

  describe("findLinkedLibrariesByProjectId", () => {
    function fakeDbForSelectJoinWhereOrder(rows: unknown[]) {
      const orderBy = vi.fn().mockResolvedValue(rows);
      const where = vi.fn().mockReturnValue({ orderBy });
      const innerJoin = vi.fn().mockReturnValue({ where });
      const from = vi.fn().mockReturnValue({ innerJoin });
      const select = vi.fn().mockReturnValue({ from });

      return {
        db: { select } as unknown as DbClient,
        select,
        where,
        orderBy,
      };
    }

    it("retorna id, nome e vínculo das libs do projeto vinculadas ao npm, ordenadas por nome, numa query só", async () => {
      const row = {
        id: "library-1",
        name: "drizzle-orm",
        ecosystem: "npm",
        packageName: "drizzle-orm",
      };
      const { db, select, where, orderBy } = fakeDbForSelectJoinWhereOrder([
        row,
      ]);

      const repository = createLibrariesRepository(db);
      const result =
        await repository.findLinkedLibrariesByProjectId("project-1");

      expect(result).toEqual([row]);
      expect(select).toHaveBeenCalledOnce();
      expect(Object.keys(select.mock.calls[0][0] as object)).toEqual([
        "id",
        "name",
        "ecosystem",
        "packageName",
      ]);
      expect(where).toHaveBeenCalledOnce();
      expect(orderBy).toHaveBeenCalledOnce();
    });
  });

  describe("findLibrariesByProjectId", () => {
    it("retorna as bibliotecas associadas ao projeto, com a versão da associação", async () => {
      const row = { ...library, version: "1.2.3" };
      const { db, where } = fakeDbForSelectJoinWhere([row]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibrariesByProjectId("project-1");

      expect(result).toEqual([row]);
      expect(where).toHaveBeenCalledOnce();
    });

    it("seleciona a categoria da associação como projectCategoryId, separada do categoryId global da biblioteca", async () => {
      const { db, select } = fakeDbForSelectJoinWhere([]);

      const repository = createLibrariesRepository(db);
      await repository.findLibrariesByProjectId("project-1");

      const fields = select.mock.calls[0][0] as Record<string, unknown>;
      expect(Object.keys(fields)).toEqual(
        expect.arrayContaining(["categoryId", "projectCategoryId", "version"]),
      );
    });

    it("retorna array vazio quando o projeto não tem bibliotecas associadas", async () => {
      const { db } = fakeDbForSelectJoinWhere([]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibrariesByProjectId("project-1");

      expect(result).toEqual([]);
    });

    it("retorna version null quando a associação não tem versão informada", async () => {
      const row = { ...library, version: null };
      const { db } = fakeDbForSelectJoinWhere([row]);

      const repository = createLibrariesRepository(db);
      const result = await repository.findLibrariesByProjectId("project-1");

      expect(result).toEqual([row]);
    });
  });
});
