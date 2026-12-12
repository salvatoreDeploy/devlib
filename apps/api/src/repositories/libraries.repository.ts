import { and, asc, eq, inArray } from "drizzle-orm";
import { libraries, projectLibraries } from "@devlib/db";
import type { PgDatabase } from "drizzle-orm/pg-core";
import type { NodePgQueryResultHKT } from "drizzle-orm/node-postgres";

// supertipo comum do client (createDb) e da transação do drizzle (db.transaction):
// o mesmo repositório roda dentro ou fora de uma transação
export type DbClient = PgDatabase<NodePgQueryResultHKT>;

export type LibraryRecord = {
  id: string;
  name: string;
  categoryId: string | null;
  notes: string | null;
  // snippet de configuração básica (Sprint 6). Opcional no tipo: queries com
  // colunas escolhidas (catálogo, joins) não trazem; quem responde usa `?? null`
  configSnippet?: string | null;
  createdAt: Date;
  updatedAt: Date;
};

// vínculo com o pacote no registry + metadados guardados (Sprint 6)
export type LibraryPackageColumns = {
  ecosystem: string | null;
  packageName: string | null;
  latestVersion: string | null;
  deprecated: string | null;
  packageDescription: string | null;
  license: string | null;
  homepageUrl: string | null;
  repositoryUrl: string | null;
  packageCheckedAt: Date | null;
};

export type LibraryDetailRecord = LibraryRecord & LibraryPackageColumns;

export type ProjectLibraryRecord = LibraryRecord & {
  version: string | null;
  // categoria da biblioteca neste projeto; categoryId continua sendo a global
  projectCategoryId: string | null;
  // metadados do npm da biblioteca, pra calcular o status da associação
  latestVersion: string | null;
  deprecated: string | null;
};

// o mínimo pra verificar em lote as libs vinculadas de um projeto
export type LinkedLibraryRecord = {
  id: string;
  name: string;
  ecosystem: string;
  packageName: string;
};

export type LibraryOverviewRecord = LibraryRecord & {
  projectsCount: number;
};

export type LibrariesRepository = {
  insertLibrary(data: {
    name: string;
    categoryId?: string | null;
    notes?: string | null;
    configSnippet?: string | null;
    // vínculo sem metadados (importação); vêm juntos ou nenhum
    ecosystem?: string;
    packageName?: string;
  }): Promise<LibraryRecord>;
  findLibraries(): Promise<LibraryRecord[]>;
  findLibraryById(id: string): Promise<LibraryDetailRecord | undefined>;
  findLibraryByPackage(
    ecosystem: string,
    packageName: string,
  ): Promise<LibraryDetailRecord | undefined>;
  // touchUpdatedAt: vincular/desvincular mudam a biblioteca; "verificar" só
  // renova os metadados (package_checked_at já registra quando)
  updateLibraryPackage(
    id: string,
    data: LibraryPackageColumns,
    options: { touchUpdatedAt: boolean },
  ): Promise<LibraryDetailRecord | undefined>;
  findLibraryByName(name: string): Promise<LibraryRecord | undefined>;
  findLibrariesByNames(names: string[]): Promise<LibraryDetailRecord[]>;
  findLibrariesByPackages(
    ecosystem: string,
    packageNames: string[],
  ): Promise<LibraryDetailRecord[]>;
  updateLibrary(
    id: string,
    data: {
      name?: string;
      categoryId?: string | null;
      notes?: string | null;
      // null limpa
      configSnippet?: string | null;
    },
  ): Promise<LibraryRecord | undefined>;
  deleteLibrary(id: string): Promise<void>;
  findLibrariesByProjectId(projectId: string): Promise<ProjectLibraryRecord[]>;
  findLinkedLibrariesByProjectId(
    projectId: string,
  ): Promise<LinkedLibraryRecord[]>;
};

export function createLibrariesRepository(db: DbClient): LibrariesRepository {
  return {
    async insertLibrary({
      name,
      categoryId,
      notes,
      configSnippet,
      ecosystem,
      packageName,
    }) {
      const rows = await db
        .insert(libraries)
        .values({
          name,
          categoryId: categoryId ?? null,
          notes: notes ?? null,
          configSnippet: configSnippet ?? null,
          ...(ecosystem && packageName ? { ecosystem, packageName } : {}),
        })
        .returning();

      return rows[0];
    },

    async findLibraries() {
      return db.select().from(libraries);
    },

    async findLibraryById(id) {
      const rows = await db
        .select()
        .from(libraries)
        .where(eq(libraries.id, id))
        .limit(1);

      return rows[0];
    },

    async findLibraryByName(name) {
      const rows = await db
        .select()
        .from(libraries)
        .where(eq(libraries.name, name))
        .limit(1);

      return rows[0];
    },

    // uma query só pra importação em lote (até 500 nomes); nome é comparado
    // de forma exata, como no unique da coluna
    async findLibrariesByNames(names) {
      if (names.length === 0) {
        return [];
      }

      return db.select().from(libraries).where(inArray(libraries.name, names));
    },

    // conflitos do vínculo em lote (importação), numa query só
    async findLibrariesByPackages(ecosystem, packageNames) {
      if (packageNames.length === 0) {
        return [];
      }

      return db
        .select()
        .from(libraries)
        .where(
          and(
            eq(libraries.ecosystem, ecosystem),
            inArray(libraries.packageName, packageNames),
          ),
        );
    },

    async findLibraryByPackage(ecosystem, packageName) {
      const rows = await db
        .select()
        .from(libraries)
        .where(
          and(
            eq(libraries.ecosystem, ecosystem),
            eq(libraries.packageName, packageName),
          ),
        )
        .limit(1);

      return rows[0];
    },

    async updateLibraryPackage(id, data, { touchUpdatedAt }) {
      const rows = await db
        .update(libraries)
        .set(touchUpdatedAt ? { ...data, updatedAt: new Date() } : data)
        .where(eq(libraries.id, id))
        .returning();

      return rows[0];
    },

    async updateLibrary(id, data) {
      const rows = await db
        .update(libraries)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(libraries.id, id))
        .returning();

      return rows[0];
    },

    async deleteLibrary(id) {
      await db.delete(libraries).where(eq(libraries.id, id));
    },

    async findLibrariesByProjectId(projectId) {
      return db
        .select({
          id: libraries.id,
          name: libraries.name,
          categoryId: libraries.categoryId,
          notes: libraries.notes,
          createdAt: libraries.createdAt,
          updatedAt: libraries.updatedAt,
          version: projectLibraries.version,
          projectCategoryId: projectLibraries.categoryId,
          latestVersion: libraries.latestVersion,
          deprecated: libraries.deprecated,
        })
        .from(projectLibraries)
        .innerJoin(libraries, eq(projectLibraries.libraryId, libraries.id))
        .where(eq(projectLibraries.projectId, projectId));
    },

    // só vínculo npm por enquanto (único provider); o CHECK do schema garante
    // ecosystem + package_name juntos
    async findLinkedLibrariesByProjectId(projectId) {
      const rows = await db
        .select({
          id: libraries.id,
          name: libraries.name,
          ecosystem: libraries.ecosystem,
          packageName: libraries.packageName,
        })
        .from(projectLibraries)
        .innerJoin(libraries, eq(projectLibraries.libraryId, libraries.id))
        .where(
          and(
            eq(projectLibraries.projectId, projectId),
            eq(libraries.ecosystem, "npm"),
          ),
        )
        .orderBy(asc(libraries.name));

      return rows as LinkedLibraryRecord[];
    },
  };
}
