import { describe, expect, it, vi } from "vitest";
import {
  CATALOG_PAGE_SIZE,
  getCatalogFacets,
  listLibrariesCatalog,
  type LibrariesCatalogRepository,
} from "./libraries-catalog.service";

const date = new Date("2026-11-11T00:00:00Z");

function library(name: string, projectsCount = 0) {
  return {
    id: `library-${name}`,
    name,
    categoryId: null,
    notes: null,
    createdAt: date,
    updatedAt: date,
    projectsCount,
    ecosystem: "npm",
    latestVersion: null,
    deprecated: null,
  };
}

function fakeRepository(
  overrides: Partial<LibrariesCatalogRepository> = {},
): LibrariesCatalogRepository {
  return {
    findLibrariesCatalog: vi
      .fn()
      .mockResolvedValue({ items: [library("react", 1)], total: 1 }),
    findEffectiveCategories: vi.fn().mockResolvedValue([]),
    findStatusInputs: vi.fn().mockResolvedValue([]),
    findCatalogFacets: vi.fn().mockResolvedValue({
      categories: [],
      hasUncategorized: false,
      tags: [],
    }),
    ...overrides,
  };
}

const filters = { usage: "all" as const };

describe("listLibrariesCatalog", () => {
  it("busca a página pedida com limite de 10 e offset correspondente, repassando filtros e usuário", async () => {
    const repository = fakeRepository({
      findLibrariesCatalog: vi
        .fn()
        .mockResolvedValue({ items: [library("react", 1)], total: 25 }),
    });

    const result = await listLibrariesCatalog(repository, "user-1", {
      filters: { q: "re", usage: "used", tagId: "tag-1" },
      page: 2,
    });

    expect(CATALOG_PAGE_SIZE).toBe(10);
    expect(repository.findLibrariesCatalog).toHaveBeenCalledWith(
      "user-1",
      { q: "re", usage: "used", tagId: "tag-1" },
      { limit: 10, offset: 10 },
    );
    expect(result).toMatchObject({ total: 25, page: 2, pageSize: 10 });
  });

  it("página além da última é ajustada: busca de novo a última página e devolve o page efetivo", async () => {
    const findLibrariesCatalog = vi
      .fn()
      .mockResolvedValueOnce({ items: [], total: 23 })
      .mockResolvedValueOnce({ items: [library("zod")], total: 23 });
    const repository = fakeRepository({ findLibrariesCatalog });

    const result = await listLibrariesCatalog(repository, "user-1", {
      filters,
      page: 9,
    });

    expect(findLibrariesCatalog).toHaveBeenCalledTimes(2);
    expect(findLibrariesCatalog).toHaveBeenLastCalledWith("user-1", filters, {
      limit: 10,
      offset: 20,
    });
    expect(result.page).toBe(3);
    expect(result.items.map((item) => item.name)).toEqual(["zod"]);
  });

  it("sem resultado: page 1, total 0, sem consultar categorias efetivas", async () => {
    const repository = fakeRepository({
      findLibrariesCatalog: vi.fn().mockResolvedValue({ items: [], total: 0 }),
    });

    const result = await listLibrariesCatalog(repository, "user-1", {
      filters,
      page: 4,
    });

    expect(result).toEqual({ items: [], total: 0, page: 1, pageSize: 10 });
    expect(repository.findLibrariesCatalog).toHaveBeenCalledOnce();
    expect(repository.findEffectiveCategories).not.toHaveBeenCalled();
  });

  it("anexa as categorias efetivas de cada biblioteca da página, agrupando projetos por categoria (ordenados por nome)", async () => {
    const repository = fakeRepository({
      findLibrariesCatalog: vi.fn().mockResolvedValue({
        items: [library("react", 3), library("zod", 0)],
        total: 2,
      }),
      findEffectiveCategories: vi.fn().mockResolvedValue([
        {
          libraryId: "library-react",
          categoryId: "cat-front",
          categoryName: "Frontend",
          projectId: "p-2",
          projectName: "Zeta",
          version: null,
        },
        {
          libraryId: "library-react",
          categoryId: "cat-ui",
          categoryName: "UI",
          projectId: "p-3",
          projectName: "Beta",
          version: null,
        },
        {
          libraryId: "library-react",
          categoryId: "cat-front",
          categoryName: "Frontend",
          projectId: "p-1",
          projectName: "Alfa",
          version: null,
        },
      ]),
    });

    const result = await listLibrariesCatalog(repository, "user-1", {
      filters,
      page: 1,
    });

    expect(repository.findEffectiveCategories).toHaveBeenCalledWith("user-1", [
      "library-react",
      "library-zod",
    ]);
    expect(result.items[0].effectiveCategories).toEqual([
      {
        id: "cat-front",
        name: "Frontend",
        projects: [
          { id: "p-1", name: "Alfa" },
          { id: "p-2", name: "Zeta" },
        ],
      },
      { id: "cat-ui", name: "UI", projects: [{ id: "p-3", name: "Beta" }] },
    ]);
    // não usada pelo usuário: lista vazia (a Home mostra a categoria global)
    expect(result.items[1].effectiveCategories).toEqual([]);
  });

  it("projetos sem categoria efetiva (nem do projeto nem global) viram uma entrada id null, por último", async () => {
    const repository = fakeRepository({
      findEffectiveCategories: vi.fn().mockResolvedValue([
        {
          libraryId: "library-react",
          categoryId: null,
          categoryName: null,
          projectId: "p-2",
          projectName: "Beta",
          version: null,
        },
        {
          libraryId: "library-react",
          categoryId: "cat-front",
          categoryName: "Frontend",
          projectId: "p-1",
          projectName: "Alfa",
          version: null,
        },
      ]),
    });

    const result = await listLibrariesCatalog(repository, "user-1", {
      filters,
      page: 1,
    });

    expect(result.items[0].effectiveCategories).toEqual([
      {
        id: "cat-front",
        name: "Frontend",
        projects: [{ id: "p-1", name: "Alfa" }],
      },
      { id: null, name: null, projects: [{ id: "p-2", name: "Beta" }] },
    ]);
  });
});

describe("listLibrariesCatalog — status", () => {
  function association(
    projectId: string,
    projectName: string,
    version: string | null,
  ) {
    return {
      libraryId: "library-react",
      categoryId: null,
      categoryName: null,
      projectId,
      projectName,
      version,
    };
  }

  async function catalogWith(
    libraryOverrides: {
      ecosystem?: string;
      latestVersion: string | null;
      deprecated: string | null;
    },
    rows: ReturnType<typeof association>[],
  ) {
    const repository = fakeRepository({
      findLibrariesCatalog: vi.fn().mockResolvedValue({
        items: [{ ...library("react", rows.length), ...libraryOverrides }],
        total: 1,
      }),
      findEffectiveCategories: vi.fn().mockResolvedValue(rows),
    });
    const result = await listLibrariesCatalog(repository, "user-1", {
      filters,
      page: 1,
    });
    return result.items[0];
  }

  it("devolve o pior status entre os projetos do usuário e os projetos em que está atrás (por nome)", async () => {
    const item = await catalogWith(
      { latestVersion: "19.1.0", deprecated: null },
      [
        association("p-1", "Zeta", "^17.0.2"),
        association("p-2", "Alfa", "^19.0.0"),
        association("p-3", "Beta", "~18.2.0"),
        association("p-4", "Gama", null),
      ],
    );

    expect(item.status).toBe("outdated");
    expect(item.latestVersion).toBe("19.1.0");
    expect(item.outdatedProjects).toEqual([
      { id: "p-3", name: "Beta", version: "~18.2.0" },
      { id: "p-1", name: "Zeta", version: "^17.0.2" },
    ]);
  });

  it("up_to_date quando todos os projetos com versão estão na major mais recente", async () => {
    const item = await catalogWith(
      { latestVersion: "19.1.0", deprecated: null },
      [association("p-1", "Alfa", "^19.0.0"), association("p-2", "Beta", null)],
    );

    expect(item.status).toBe("up_to_date");
    expect(item.outdatedProjects).toEqual([]);
  });

  it("deprecated vence, mas ainda lista os projetos em que está atrás", async () => {
    const item = await catalogWith(
      { latestVersion: "2.88.2", deprecated: "request has been deprecated" },
      [association("p-1", "Alfa", "^1.0.0"), association("p-2", "Beta", null)],
    );

    expect(item.status).toBe("deprecated");
    expect(item.outdatedProjects).toEqual([
      { id: "p-1", name: "Alfa", version: "^1.0.0" },
    ]);
  });

  it("biblioteca PyPI usa as versões do Python, sem expor o ecossistema", async () => {
    const item = await catalogWith(
      { ecosystem: "pypi", latestVersion: "5.2", deprecated: null },
      [
        association("p-1", "Alfa", ">=4.2,<5"),
        association("p-2", "Beta", "==5.1"),
      ],
    );

    expect(item.status).toBe("outdated");
    expect(item.outdatedProjects).toEqual([
      { id: "p-1", name: "Alfa", version: ">=4.2,<5" },
    ]);
    expect(item).not.toHaveProperty("ecosystem");
  });

  it("status null quando a biblioteca não é usada pelo usuário, mesmo depreciada", async () => {
    const item = await catalogWith(
      { latestVersion: "2.88.2", deprecated: "request has been deprecated" },
      [],
    );

    expect(item.status).toBeNull();
    expect(item.latestVersion).toBe("2.88.2");
    expect(item.outdatedProjects).toEqual([]);
  });

  it("status null sem versão mais recente (sem vínculo ou não verificada)", async () => {
    const item = await catalogWith({ latestVersion: null, deprecated: null }, [
      association("p-1", "Alfa", "^1.0.0"),
    ]);

    expect(item.status).toBeNull();
    expect(item.outdatedProjects).toEqual([]);
  });
});

// uma linha por associação da biblioteca num projeto do usuário
function statusInput(
  libraryId: string,
  version: string | null,
  latestVersion: string | null,
  deprecated: string | null = null,
  ecosystem = "npm",
) {
  return { libraryId, version, ecosystem, latestVersion, deprecated };
}

// react: atrás em um projeto e em dia no outro → outdated; request: depreciada
// (e também atrás); vite e next: em dia; zod (sem versão) e pg (sem vínculo)
// não têm status
const statusInputs = [
  statusInput("react", "^19.0.0", "19.1.0"),
  statusInput("react", "^18.2.0", "19.1.0"),
  statusInput("request", "^1.0.0", "2.88.2", "request has been deprecated"),
  statusInput("vite", "^7.0.0", "7.1.0"),
  statusInput("next", "^16.0.0", "16.0.1"),
  statusInput("next", null, "16.0.1"),
  statusInput("zod", null, "4.0.0"),
  statusInput("pg", "^8.0.0", null),
];

describe("listLibrariesCatalog — filtro status", () => {
  it.each([
    ["up_to_date", ["next", "vite"]],
    ["outdated", ["react"]],
    ["deprecated", ["request"]],
  ] as const)(
    "%s: restringe a consulta às bibliotecas cujo pior status é esse, mantendo os outros filtros",
    async (status, expectedIds) => {
      const repository = fakeRepository({
        findStatusInputs: vi.fn().mockResolvedValue(statusInputs),
      });

      await listLibrariesCatalog(repository, "user-1", {
        filters: { q: "re", usage: "used", status },
        page: 1,
      });

      expect(repository.findStatusInputs).toHaveBeenCalledWith("user-1");
      const [userId, sentFilters] = vi.mocked(repository.findLibrariesCatalog)
        .mock.calls[0];
      expect(userId).toBe("user-1");
      expect({
        ...sentFilters,
        libraryIds: [...(sentFilters.libraryIds ?? [])].sort(),
      }).toEqual({ q: "re", usage: "used", libraryIds: expectedIds });
    },
  );

  it("nenhuma biblioteca com o status: página vazia sem consultar o catálogo", async () => {
    const repository = fakeRepository({
      findStatusInputs: vi
        .fn()
        .mockResolvedValue([statusInput("vite", "^7.0.0", "7.1.0")]),
    });

    const result = await listLibrariesCatalog(repository, "user-1", {
      filters: { usage: "all", status: "deprecated" },
      page: 4,
    });

    expect(result).toEqual({ items: [], total: 0, page: 1, pageSize: 10 });
    expect(repository.findLibrariesCatalog).not.toHaveBeenCalled();
  });

  it("sem o filtro, não calcula o status do catálogo inteiro", async () => {
    const repository = fakeRepository();

    await listLibrariesCatalog(repository, "user-1", { filters, page: 1 });

    expect(repository.findStatusInputs).not.toHaveBeenCalled();
  });
});

describe("getCatalogFacets", () => {
  it("statusCounts conta cada biblioteca uma vez, pelo pior status; sem status fica de fora", async () => {
    const repository = fakeRepository({
      findStatusInputs: vi.fn().mockResolvedValue(statusInputs),
    });

    const result = await getCatalogFacets(repository, "user-1");

    expect(repository.findStatusInputs).toHaveBeenCalledWith("user-1");
    expect(result.statusCounts).toEqual({
      up_to_date: 2,
      outdated: 1,
      deprecated: 1,
    });
  });

  it("statusCounts inclui as bibliotecas PyPI, pelas versões do Python", async () => {
    const repository = fakeRepository({
      findStatusInputs: vi
        .fn()
        .mockResolvedValue([
          statusInput("django", "~=4.2", "5.2", null, "pypi"),
          statusInput("requests", "2.32", "2.32.3", null, "pypi"),
        ]),
    });

    const result = await getCatalogFacets(repository, "user-1");

    expect(result.statusCounts).toEqual({
      up_to_date: 1,
      outdated: 1,
      deprecated: 0,
    });
  });

  it("statusCounts vem zerado quando o usuário não usa nenhuma biblioteca", async () => {
    const result = await getCatalogFacets(fakeRepository(), "user-1");

    expect(result.statusCounts).toEqual({
      up_to_date: 0,
      outdated: 0,
      deprecated: 0,
    });
  });

  it("ordena as categorias: globais por nome, depois as de projeto por projeto e nome; tags por nome", async () => {
    const repository = fakeRepository({
      findCatalogFacets: vi.fn().mockResolvedValue({
        categories: [
          {
            id: "c-estado",
            name: "Estado",
            projectId: "p-b",
            projectName: "Beta",
          },
          { id: "c-orm", name: "ORM", projectId: null, projectName: null },
          {
            id: "c-infra",
            name: "Infra",
            projectId: "p-a",
            projectName: "Alfa",
          },
          {
            id: "c-front",
            name: "Frontend",
            projectId: null,
            projectName: null,
          },
          { id: "c-api", name: "API", projectId: "p-a", projectName: "Alfa" },
        ],
        hasUncategorized: true,
        tags: [
          { id: "t-ui", name: "ui" },
          { id: "t-auth", name: "Auth" },
        ],
      }),
    });

    const facets = await getCatalogFacets(repository, "user-1");

    expect(repository.findCatalogFacets).toHaveBeenCalledWith("user-1");
    expect(facets.categories.map((category) => category.id)).toEqual([
      "c-front",
      "c-orm",
      "c-api",
      "c-infra",
      "c-estado",
    ]);
    expect(facets.hasUncategorized).toBe(true);
    expect(facets.tags.map((tag) => tag.name)).toEqual(["Auth", "ui"]);
  });
});
