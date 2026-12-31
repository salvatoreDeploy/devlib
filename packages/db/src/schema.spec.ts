import { describe, it, expect } from "vitest";
import { getTableColumns } from "drizzle-orm";
import { getTableConfig } from "drizzle-orm/pg-core";
import {
  users,
  refreshTokens,
  categories,
  tags,
  projects,
  libraries,
  projectLibraries,
  libraryTags,
  librarySnippets,
  libraryCompanionPackages,
  articles,
  ARTICLE_CATEGORIES,
} from "./schema";

describe("users", () => {
  it("tem as colunas esperadas", () => {
    const columns = getTableColumns(users);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining([
        "id",
        "email",
        "passwordHash",
        "name",
        "avatarUrl",
        "createdAt",
        "updatedAt",
      ]),
    );
  });

  it("email é obrigatório e único", () => {
    const columns = getTableColumns(users);

    expect(columns.email.notNull).toBe(true);
    expect(columns.email.isUnique).toBe(true);
  });

  it("passwordHash é obrigatório", () => {
    const columns = getTableColumns(users);

    expect(columns.passwordHash.notNull).toBe(true);
  });

  it("name e avatarUrl são opcionais", () => {
    const columns = getTableColumns(users);

    expect(columns.name.notNull).toBe(false);
    expect(columns.avatarUrl.notNull).toBe(false);
  });

  it("role é obrigatório, nasce como user e tem CHECK dos papéis válidos", () => {
    const columns = getTableColumns(users);
    const { checks } = getTableConfig(users);

    expect(columns.role.notNull).toBe(true);
    expect(columns.role.default).toBe("user");
    expect(checks.map((check) => check.name)).toEqual(["users_role_valid"]);
  });
});

describe("refreshTokens", () => {
  it("tem as colunas esperadas", () => {
    const columns = getTableColumns(refreshTokens);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining([
        "id",
        "userId",
        "tokenHash",
        "expiresAt",
        "createdAt",
        "revokedAt",
      ]),
    );
  });

  it("userId, tokenHash e expiresAt são obrigatórios", () => {
    const columns = getTableColumns(refreshTokens);

    expect(columns.userId.notNull).toBe(true);
    expect(columns.tokenHash.notNull).toBe(true);
    expect(columns.expiresAt.notNull).toBe(true);
  });

  it("revokedAt é opcional", () => {
    const columns = getTableColumns(refreshTokens);

    expect(columns.revokedAt.notNull).toBe(false);
  });
});

describe("categories", () => {
  it("tem as colunas esperadas", () => {
    const columns = getTableColumns(categories);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining(["id", "projectId", "name", "createdAt"]),
    );
  });

  it("name é obrigatório; projectId é opcional (null = categoria predefinida/global)", () => {
    const columns = getTableColumns(categories);

    expect(columns.name.notNull).toBe(true);
    expect(columns.projectId.notNull).toBe(false);
  });

  it("nome é único dentro do mesmo projeto (constraint composta project_id+name)", () => {
    const { uniqueConstraints } = getTableConfig(categories);

    const composite = uniqueConstraints.find(
      (constraint) =>
        constraint.columns
          .map((column) => column.name)
          .sort()
          .join(",") === "name,project_id",
    );
    expect(composite).toBeDefined();
  });

  it("nome é único entre as categorias globais (índice único parcial project_id IS NULL)", () => {
    const { indexes } = getTableConfig(categories);

    const globalNameIndex = indexes.find(
      (index) => index.config.name === "categories_global_name_unique",
    );
    expect(globalNameIndex).toBeDefined();
    expect(globalNameIndex?.config.unique).toBe(true);
    expect(globalNameIndex?.config.columns.map((c) => c.name)).toEqual([
      "name",
    ]);
  });
});

describe("tags", () => {
  it("tem as colunas esperadas", () => {
    const columns = getTableColumns(tags);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining(["id", "name", "createdAt"]),
    );
  });

  it("name é obrigatório e único", () => {
    const columns = getTableColumns(tags);

    expect(columns.name.notNull).toBe(true);
    expect(columns.name.isUnique).toBe(true);
  });
});

describe("projects", () => {
  it("tem as colunas esperadas", () => {
    const columns = getTableColumns(projects);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining([
        "id",
        "userId",
        "name",
        "description",
        "createdAt",
        "updatedAt",
      ]),
    );
  });

  it("userId e name são obrigatórios", () => {
    const columns = getTableColumns(projects);

    expect(columns.userId.notNull).toBe(true);
    expect(columns.name.notNull).toBe(true);
  });

  it("description é opcional", () => {
    const columns = getTableColumns(projects);

    expect(columns.description.notNull).toBe(false);
  });

  it("nome é único por usuário (constraint composta user_id+name)", () => {
    const { uniqueConstraints } = getTableConfig(projects);

    const composite = uniqueConstraints.find(
      (constraint) =>
        constraint.columns
          .map((column) => column.name)
          .sort()
          .join(",") === "name,user_id",
    );
    expect(composite).toBeDefined();
  });
});

describe("libraries", () => {
  it("tem as colunas esperadas", () => {
    const columns = getTableColumns(libraries);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining([
        "id",
        "name",
        "categoryId",
        "notes",
        "createdAt",
        "updatedAt",
      ]),
    );
  });

  it("name é obrigatório e único", () => {
    const columns = getTableColumns(libraries);

    expect(columns.name.notNull).toBe(true);
    expect(columns.name.isUnique).toBe(true);
  });

  it("categoryId e notes são opcionais", () => {
    const columns = getTableColumns(libraries);

    expect(columns.categoryId.notNull).toBe(false);
    expect(columns.notes.notNull).toBe(false);
  });

  it("não tem mais config_snippet (Sprint 6: substituída por library_snippets)", () => {
    const columns = getTableColumns(libraries);

    expect(columns).not.toHaveProperty("configSnippet");
  });

  describe("vínculo com o pacote no registry (Sprint 6)", () => {
    const packageColumns = {
      ecosystem: "ecosystem",
      packageName: "package_name",
      latestVersion: "latest_version",
      deprecated: "deprecated",
      packageDescription: "package_description",
      license: "license",
      homepageUrl: "homepage_url",
      repositoryUrl: "repository_url",
      packageCheckedAt: "package_checked_at",
    } as const;

    it("tem as colunas do vínculo e dos metadados, todas opcionais (libs existentes ficam sem vínculo)", () => {
      const columns = getTableColumns(libraries);

      for (const [key, dbName] of Object.entries(packageColumns)) {
        const column = columns[key as keyof typeof columns];
        expect(column, key).toBeDefined();
        expect(column.name).toBe(dbName);
        expect(column.notNull, key).toBe(false);
      }
    });

    it("package_checked_at é timestamp com fuso; os demais são texto", () => {
      const columns = getTableColumns(libraries);

      expect(columns.packageCheckedAt.getSQLType()).toBe(
        "timestamp with time zone",
      );
      for (const key of [
        "ecosystem",
        "packageName",
        "latestVersion",
        "deprecated",
        "packageDescription",
        "license",
        "homepageUrl",
        "repositoryUrl",
      ] as const) {
        expect(columns[key].getSQLType(), key).toBe("text");
      }
    });

    it("peer_dependencies é jsonb opcional (null = nunca verificado; peers sugeridos do npm)", () => {
      const columns = getTableColumns(libraries);

      expect(columns.peerDependencies.name).toBe("peer_dependencies");
      expect(columns.peerDependencies.getSQLType()).toBe("jsonb");
      expect(columns.peerDependencies.notNull).toBe(false);
    });

    it("um mesmo pacote só pode estar vinculado a uma biblioteca (índice único parcial ecosystem + package_name)", () => {
      const { indexes } = getTableConfig(libraries);

      const packageIndex = indexes.find(
        (index) =>
          index.config.name === "libraries_ecosystem_package_name_unique",
      );
      expect(packageIndex).toBeDefined();
      expect(packageIndex?.config.unique).toBe(true);
      expect(packageIndex?.config.columns.map((c) => c.name)).toEqual([
        "ecosystem",
        "package_name",
      ]);
      expect(packageIndex?.config.where).toBeDefined();
    });

    it("CHECKs: ecosystem só npm/pypi, e ecosystem + package_name vêm juntos", () => {
      const { checks } = getTableConfig(libraries);

      expect(checks.map((check) => check.name).sort()).toEqual([
        "libraries_ecosystem_valid",
        "libraries_package_link_complete",
      ]);
    });
  });
});

describe("projectLibraries", () => {
  it("tem as colunas esperadas", () => {
    const columns = getTableColumns(projectLibraries);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining([
        "id",
        "projectId",
        "libraryId",
        "version",
        "createdAt",
      ]),
    );
  });

  it("projectId e libraryId são obrigatórios", () => {
    const columns = getTableColumns(projectLibraries);

    expect(columns.projectId.notNull).toBe(true);
    expect(columns.libraryId.notNull).toBe(true);
  });

  it("version é opcional", () => {
    const columns = getTableColumns(projectLibraries);

    expect(columns.version.notNull).toBe(false);
  });

  it("categoryId é opcional (null = usa a categoria global da biblioteca)", () => {
    const columns = getTableColumns(projectLibraries);

    expect(columns.categoryId).toBeDefined();
    expect(columns.categoryId.name).toBe("category_id");
    expect(columns.categoryId.notNull).toBe(false);
  });

  it("categoryId referencia categories com onDelete set null", () => {
    const { foreignKeys } = getTableConfig(projectLibraries);

    const categoryFk = foreignKeys.find((fk) =>
      fk
        .reference()
        .columns.map((column) => column.name)
        .includes("category_id"),
    );
    expect(categoryFk).toBeDefined();
    expect(getTableConfig(categoryFk!.reference().foreignTable).name).toBe(
      "categories",
    );
    expect(categoryFk?.onDelete).toBe("set null");
  });
});

describe("libraryTags", () => {
  it("tem as colunas esperadas (chave composta, sem id próprio)", () => {
    const columns = getTableColumns(libraryTags);

    expect(Object.keys(columns)).toEqual(
      expect.arrayContaining(["libraryId", "tagId"]),
    );
    expect(columns.id).toBeUndefined();
  });

  it("libraryId e tagId são obrigatórios", () => {
    const columns = getTableColumns(libraryTags);

    expect(columns.libraryId.notNull).toBe(true);
    expect(columns.tagId.notNull).toBe(true);
  });
});

describe("librarySnippets (Sprint 6)", () => {
  it("chama library_snippets e tem id, library_id, title, content, position e created_at", () => {
    const columns = getTableColumns(librarySnippets);

    expect(getTableConfig(librarySnippets).name).toBe("library_snippets");
    expect(columns.id.name).toBe("id");
    expect(columns.libraryId.name).toBe("library_id");
    expect(columns.title.name).toBe("title");
    expect(columns.content.name).toBe("content");
    expect(columns.position.name).toBe("position");
    expect(columns.createdAt.name).toBe("created_at");
  });

  it("title e content são texto; position é inteiro; todos obrigatórios", () => {
    const columns = getTableColumns(librarySnippets);

    expect(columns.title.getSQLType()).toBe("text");
    expect(columns.content.getSQLType()).toBe("text");
    expect(columns.position.getSQLType()).toBe("integer");
    for (const key of ["libraryId", "title", "content", "position"] as const) {
      expect(columns[key].notNull, key).toBe(true);
    }
  });

  it("libraryId referencia libraries com onDelete cascade", () => {
    const { foreignKeys } = getTableConfig(librarySnippets);

    const libraryFk = foreignKeys.find((fk) =>
      fk
        .reference()
        .columns.map((column) => column.name)
        .includes("library_id"),
    );
    expect(libraryFk).toBeDefined();
    expect(getTableConfig(libraryFk!.reference().foreignTable).name).toBe(
      "libraries",
    );
    expect(libraryFk?.onDelete).toBe("cascade");
  });

  it("posição é única dentro da biblioteca (constraint library_id+position)", () => {
    const { uniqueConstraints } = getTableConfig(librarySnippets);

    const composite = uniqueConstraints.find(
      (constraint) =>
        constraint.columns
          .map((column) => column.name)
          .sort()
          .join(",") === "library_id,position",
    );
    expect(composite).toBeDefined();
  });
});

describe("libraryCompanionPackages (Sprint 6)", () => {
  it("chama library_companion_packages e tem id, library_id, package_name, dev, position e created_at", () => {
    const columns = getTableColumns(libraryCompanionPackages);

    expect(getTableConfig(libraryCompanionPackages).name).toBe(
      "library_companion_packages",
    );
    expect(columns.id.name).toBe("id");
    expect(columns.libraryId.name).toBe("library_id");
    expect(columns.packageName.name).toBe("package_name");
    expect(columns.dev.name).toBe("dev");
    expect(columns.position.name).toBe("position");
    expect(columns.createdAt.name).toBe("created_at");
  });

  it("package_name é texto, dev é boolean com default false, position é inteiro; todos obrigatórios", () => {
    const columns = getTableColumns(libraryCompanionPackages);

    expect(columns.packageName.getSQLType()).toBe("text");
    expect(columns.dev.getSQLType()).toBe("boolean");
    expect(columns.dev.default).toBe(false);
    expect(columns.position.getSQLType()).toBe("integer");
    for (const key of [
      "libraryId",
      "packageName",
      "dev",
      "position",
    ] as const) {
      expect(columns[key].notNull, key).toBe(true);
    }
  });

  it("libraryId referencia libraries com onDelete cascade", () => {
    const { foreignKeys } = getTableConfig(libraryCompanionPackages);

    const libraryFk = foreignKeys.find((fk) =>
      fk
        .reference()
        .columns.map((column) => column.name)
        .includes("library_id"),
    );
    expect(libraryFk).toBeDefined();
    expect(getTableConfig(libraryFk!.reference().foreignTable).name).toBe(
      "libraries",
    );
    expect(libraryFk?.onDelete).toBe("cascade");
  });

  it("posição é única dentro da biblioteca (constraint library_id+position)", () => {
    const { uniqueConstraints } = getTableConfig(libraryCompanionPackages);

    const composite = uniqueConstraints.find(
      (constraint) =>
        constraint.columns
          .map((column) => column.name)
          .sort()
          .join(",") === "library_id,position",
    );
    expect(composite).toBeDefined();
  });
});

describe("articles", () => {
  it("tem as colunas esperadas", () => {
    expect(Object.keys(getTableColumns(articles)).sort()).toEqual(
      [
        "id",
        "authorId",
        "title",
        "slug",
        "summary",
        "category",
        "body",
        "status",
        "publishedAt",
        "createdAt",
        "updatedAt",
      ].sort(),
    );
  });

  it("nasce como rascunho, com resumo e corpo vazios e sem data de publicação", () => {
    const columns = getTableColumns(articles);

    expect(columns.status.default).toBe("draft");
    expect(columns.summary.default).toBe("");
    expect(columns.body.default).toBe("");
    expect(columns.publishedAt.notNull).toBe(false);
  });

  it("slug é único", () => {
    expect(getTableColumns(articles).slug.isUnique).toBe(true);
  });

  it("autor com artigos não pode ser apagado (onDelete restrict)", () => {
    const [authorFk] = getTableConfig(articles).foreignKeys;

    expect(authorFk.reference().foreignTable).toBe(users);
    expect(authorFk.onDelete).toBe("restrict");
  });

  it("CHECKs: categoria e situação válidas, e publicado só completo", () => {
    const { checks } = getTableConfig(articles);

    expect(checks.map((check) => check.name).sort()).toEqual([
      "articles_category_valid",
      "articles_published_complete",
      "articles_status_valid",
    ]);
    expect(ARTICLE_CATEGORIES).toEqual([
      "decisions",
      "versioning",
      "security",
      "guides",
      "open_source",
    ]);
  });
});
