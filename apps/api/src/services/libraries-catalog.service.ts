import type { LibraryOverviewRecord } from "../repositories/libraries.repository";
import type {
  CatalogFacets,
  CatalogLibraryRecord,
  CatalogFilters,
  EffectiveCategoryRow,
  LibrariesCatalogDataRepository,
} from "../repositories/libraries-catalog.repository";
import {
  computeAssociationStatus,
  worstStatus,
  type LibraryStatus,
} from "./library-status";

export type { CatalogFacets, CatalogFilters };
export type LibrariesCatalogRepository = LibrariesCatalogDataRepository;

// página fixa (decisão do backlog: sem seletor de itens por página)
export const CATALOG_PAGE_SIZE = 10;

export type EffectiveCategory = {
  // null = projetos em que a lib não tem categoria efetiva
  id: string | null;
  name: string | null;
  projects: { id: string; name: string }[];
};

export type OutdatedProject = { id: string; name: string; version: string };

export type LibraryCatalogRecord = LibraryOverviewRecord & {
  effectiveCategories: EffectiveCategory[];
  // pior status entre os projetos do usuário (null: não usada ou sem dado)
  status: LibraryStatus | null;
  latestVersion: string | null;
  // projetos do usuário em que a lib está desatualizada, por nome
  outdatedProjects: OutdatedProject[];
};

export type LibrariesCatalogPage = {
  items: LibraryCatalogRecord[];
  total: number;
  page: number;
  pageSize: number;
};

const collator = new Intl.Collator("pt-BR", { sensitivity: "base" });

function groupEffectiveCategories(
  rows: EffectiveCategoryRow[],
): Map<string, EffectiveCategory[]> {
  const byLibrary = new Map<string, Map<string | null, EffectiveCategory>>();

  for (const row of rows) {
    const categoriesOfLibrary =
      byLibrary.get(row.libraryId) ??
      new Map<string | null, EffectiveCategory>();
    byLibrary.set(row.libraryId, categoriesOfLibrary);

    const category = categoriesOfLibrary.get(row.categoryId) ?? {
      id: row.categoryId,
      name: row.categoryName,
      projects: [],
    };
    categoriesOfLibrary.set(row.categoryId, category);
    category.projects.push({ id: row.projectId, name: row.projectName });
  }

  const result = new Map<string, EffectiveCategory[]>();
  for (const [libraryId, categoriesOfLibrary] of byLibrary) {
    const list = [...categoriesOfLibrary.values()];
    for (const category of list) {
      category.projects.sort((a, b) => collator.compare(a.name, b.name));
    }
    // por nome; "sem categoria" (id null) por último
    list.sort((a, b) => {
      if (a.id === null) return 1;
      if (b.id === null) return -1;
      return collator.compare(a.name ?? "", b.name ?? "");
    });
    result.set(libraryId, list);
  }
  return result;
}

function libraryStatus(
  library: CatalogLibraryRecord,
  associations: EffectiveCategoryRow[],
): Pick<LibraryCatalogRecord, "status" | "outdatedProjects"> {
  const outdatedProjects: OutdatedProject[] = [];
  const statuses = associations.map(({ version, projectId, projectName }) => {
    const input = { version, latestVersion: library.latestVersion };
    // a versão atrasada é informação mesmo quando a depreciação vence no status
    if (
      version &&
      computeAssociationStatus({ ...input, deprecated: null }) === "outdated"
    ) {
      outdatedProjects.push({ id: projectId, name: projectName, version });
    }
    return computeAssociationStatus({
      ...input,
      deprecated: library.deprecated,
    });
  });

  outdatedProjects.sort((a, b) => collator.compare(a.name, b.name));
  return { status: worstStatus(statuses), outdatedProjects };
}

export async function listLibrariesCatalog(
  repository: LibrariesCatalogRepository,
  userId: string,
  { filters, page }: { filters: CatalogFilters; page: number },
): Promise<LibrariesCatalogPage> {
  const fetchPage = (pageNumber: number) =>
    repository.findLibrariesCatalog(userId, filters, {
      limit: CATALOG_PAGE_SIZE,
      offset: (pageNumber - 1) * CATALOG_PAGE_SIZE,
    });

  let currentPage = page;
  let { items, total } = await fetchPage(currentPage);

  if (total === 0) {
    return { items: [], total: 0, page: 1, pageSize: CATALOG_PAGE_SIZE };
  }

  // página além da última: devolve a última (mesmo comportamento da aba do projeto)
  const lastPage = Math.ceil(total / CATALOG_PAGE_SIZE);
  if (currentPage > lastPage) {
    currentPage = lastPage;
    ({ items, total } = await fetchPage(currentPage));
  }

  const associations = await repository.findEffectiveCategories(
    userId,
    items.map((item) => item.id),
  );
  const effective = groupEffectiveCategories(associations);

  return {
    // a mensagem de depreciação fica no detalhe da biblioteca; aqui só o status
    items: items.map(({ deprecated, ...item }) => ({
      ...item,
      effectiveCategories: effective.get(item.id) ?? [],
      ...libraryStatus(
        { ...item, deprecated },
        associations.filter((row) => row.libraryId === item.id),
      ),
    })),
    total,
    page: currentPage,
    pageSize: CATALOG_PAGE_SIZE,
  };
}

export async function getCatalogFacets(
  repository: LibrariesCatalogRepository,
  userId: string,
): Promise<CatalogFacets> {
  const facets = await repository.findCatalogFacets(userId);

  // globais primeiro (por nome); depois as de projeto, por projeto e nome
  const categories = [...facets.categories].sort((a, b) => {
    if ((a.projectId === null) !== (b.projectId === null)) {
      return a.projectId === null ? -1 : 1;
    }
    return (
      collator.compare(a.projectName ?? "", b.projectName ?? "") ||
      collator.compare(a.name, b.name)
    );
  });
  const tags = [...facets.tags].sort((a, b) =>
    collator.compare(a.name, b.name),
  );

  return { categories, hasUncategorized: facets.hasUncategorized, tags };
}
