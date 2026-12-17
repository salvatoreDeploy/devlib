import { asc, eq } from "drizzle-orm";
import { libraryCompanionPackages, type createDb } from "@devlib/db";

export type DbClient = ReturnType<typeof createDb>;

export type LibraryCompanionPackageRecord = {
  id: string;
  libraryId: string;
  packageName: string;
  dev: boolean;
  position: number;
  createdAt: Date;
};

export type NewLibraryCompanionPackage = { packageName: string; dev: boolean };

export type LibraryCompanionPackagesRepository = {
  listLibraryCompanionPackages(
    libraryId: string,
  ): Promise<LibraryCompanionPackageRecord[]>;
  replaceLibraryCompanionPackages(
    libraryId: string,
    companionPackages: NewLibraryCompanionPackage[],
  ): Promise<LibraryCompanionPackageRecord[]>;
};

function byPosition(
  a: LibraryCompanionPackageRecord,
  b: LibraryCompanionPackageRecord,
) {
  return a.position - b.position;
}

export function createLibraryCompanionPackagesRepository(
  db: DbClient,
): LibraryCompanionPackagesRepository {
  return {
    async listLibraryCompanionPackages(libraryId) {
      return db
        .select()
        .from(libraryCompanionPackages)
        .where(eq(libraryCompanionPackages.libraryId, libraryId))
        .orderBy(asc(libraryCompanionPackages.position));
    },

    // mesma estratégia dos snippets: a lista é sempre regravada inteira —
    // apagar + inserir na mesma transação evita ficar com metade se o insert
    // falhar e dispensa reordenar contra o unique (library_id, position)
    async replaceLibraryCompanionPackages(libraryId, companionPackages) {
      return db.transaction(async (tx) => {
        await tx
          .delete(libraryCompanionPackages)
          .where(eq(libraryCompanionPackages.libraryId, libraryId));

        if (companionPackages.length === 0) {
          return [];
        }

        const inserted = await tx
          .insert(libraryCompanionPackages)
          .values(
            companionPackages.map((companion, position) => ({
              libraryId,
              packageName: companion.packageName,
              dev: companion.dev,
              position,
            })),
          )
          .returning();

        return inserted.sort(byPosition);
      });
    },
  };
}
