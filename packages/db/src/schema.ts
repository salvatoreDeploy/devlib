import {
  pgTable,
  uuid,
  text,
  timestamp,
  unique,
  uniqueIndex,
  primaryKey,
  check,
  integer,
  boolean,
  jsonb,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

// papéis do painel /admin: author só mexe nos próprios artigos, admin em tudo
export const USER_ROLES = ["user", "author", "admin"] as const;

export type UserRole = (typeof USER_ROLES)[number];

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    name: text("name"),
    avatarUrl: text("avatar_url"),
    role: text("role", { enum: USER_ROLES }).notNull().default("user"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // texto + CHECK em vez de pgEnum, como em libraries.ecosystem
    check(
      "users_role_valid",
      sql`${table.role} IN ('user', 'author', 'admin')`,
    ),
  ],
);

export const refreshTokens = pgTable("refresh_tokens", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  tokenHash: text("token_hash").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
  revokedAt: timestamp("revoked_at", { withTimezone: true }),
});

export const tags = pgTable("tags", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

// nome único por usuário — dois usuários podem ter projetos de mesmo nome
export const projects = pgTable(
  "projects",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    description: text("description"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique().on(table.userId, table.name)],
);

// project_id nulo = categoria predefinida/global (visível pra todos os
// projetos); preenchido = categoria custom, só do projeto dono. Duas
// constraints de unicidade porque são dois escopos diferentes: nome único
// dentro do mesmo projeto (constraint composta) e nome único entre as
// categorias globais (índice único parcial, já que um unique(project_id,
// name) comum não impede duas linhas com project_id NULL e mesmo name —
// Postgres trata NULL como distinto de NULL numa constraint multi-coluna).
export const categories = pgTable(
  "categories",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id").references(() => projects.id, {
      onDelete: "cascade",
    }),
    name: text("name").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    unique().on(table.projectId, table.name),
    uniqueIndex("categories_global_name_unique")
      .on(table.name)
      .where(sql`${table.projectId} IS NULL`),
  ],
);

// peer do pacote vinculado, como o npm publica na versão `latest` (Sprint 6)
// — sugestão de pacote complementar, nunca adicionado sozinho
export type LibraryPeerDependency = {
  packageName: string;
  // faixa como publicada (ex: "^18 || ^19")
  versionRange: string;
  // peerDependenciesMeta[nome].optional === true
  optional: boolean;
};

export const libraries = pgTable(
  "libraries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull().unique(),
    categoryId: uuid("category_id").references(() => categories.id),
    notes: text("notes"),
    // vínculo com o pacote no registry (Sprint 6). O `name` do catálogo é
    // livre ("tailwind css"); o pacote real fica aqui ("tailwindcss"). Sem
    // vínculo, sem versão/status — nunca deduzido pelo nome
    ecosystem: text("ecosystem"),
    packageName: text("package_name"),
    // metadados do registry, guardados no banco e atualizados só ao vincular
    // e pelo "Verificar" — as telas leem daqui, nunca do npm direto
    latestVersion: text("latest_version"),
    // mensagem de deprecated do npm; null = não depreciado
    deprecated: text("deprecated"),
    packageDescription: text("package_description"),
    license: text("license"),
    homepageUrl: text("homepage_url"),
    repositoryUrl: text("repository_url"),
    packageCheckedAt: timestamp("package_checked_at", { withTimezone: true }),
    // peers da versão `latest`, regravados junto com os outros metadados;
    // null = nunca verificado (vinculado pela importação ou sem vínculo)
    peerDependencies:
      jsonb("peer_dependencies").$type<LibraryPeerDependency[]>(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    // um pacote só pode estar vinculado a uma biblioteca do catálogo
    uniqueIndex("libraries_ecosystem_package_name_unique")
      .on(table.ecosystem, table.packageName)
      .where(sql`${table.packageName} IS NOT NULL`),
    // texto + CHECK em vez de pgEnum: ganhar um ecossistema novo é trocar o
    // CHECK, não um ALTER TYPE
    check(
      "libraries_ecosystem_valid",
      sql`${table.ecosystem} IS NULL OR ${table.ecosystem} IN ('npm', 'pypi')`,
    ),
    // vínculo vem completo: os dois preenchidos ou os dois nulos
    check(
      "libraries_package_link_complete",
      sql`(${table.ecosystem} IS NULL) = (${table.packageName} IS NULL)`,
    ),
  ],
);

export const projectLibraries = pgTable(
  "project_libraries",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    projectId: uuid("project_id")
      .notNull()
      .references(() => projects.id, { onDelete: "cascade" }),
    libraryId: uuid("library_id")
      .notNull()
      .references(() => libraries.id, { onDelete: "cascade" }),
    version: text("version"),
    // categoria da biblioteca dentro deste projeto (global ou do próprio
    // projeto); null = usa a categoria global da biblioteca. set null: excluir
    // a categoria do projeto volta a lib pro padrão em vez de travar o delete
    categoryId: uuid("category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique().on(table.projectId, table.libraryId)],
);

export const libraryTags = pgTable(
  "library_tags",
  {
    libraryId: uuid("library_id")
      .notNull()
      .references(() => libraries.id, { onDelete: "cascade" }),
    tagId: uuid("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.libraryId, table.tagId] })],
);

// snippets de configuração da biblioteca, um por arquivo (Sprint 6) —
// substituíram `libraries.config_snippet` (copiada pra cá e removida na
// migration 0011). A lista é sempre regravada inteira
// (PUT /libraries/:id/snippets); `position` é a ordem das abas no detalhe.
// O título único por biblioteca é regra de validação da API, não do banco.
export const librarySnippets = pgTable(
  "library_snippets",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    libraryId: uuid("library_id")
      .notNull()
      .references(() => libraries.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    // guardado como veio — é código, indentação e quebras de linha importam
    content: text("content").notNull(),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique().on(table.libraryId, table.position)],
);

// pacotes instalados junto com o pacote vinculado (Sprint 6) — ex: drizzle-orm
// precisa de `pg` e de `drizzle-kit` (dev). Só fazem sentido com vínculo npm:
// desvincular a biblioteca apaga a lista. Sempre regravada inteira
// (PUT /libraries/:id/companion-packages); `position` é a ordem no comando
// de instalação. Nome único por biblioteca e "não é o pacote vinculado" são
// regras de validação da API, não do banco.
export const libraryCompanionPackages = pgTable(
  "library_companion_packages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    libraryId: uuid("library_id")
      .notNull()
      .references(() => libraries.id, { onDelete: "cascade" }),
    packageName: text("package_name").notNull(),
    // true → `npm i -D`
    dev: boolean("dev").notNull().default(false),
    position: integer("position").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [unique().on(table.libraryId, table.position)],
);

// categorias fixas do blog; os nomes exibidos ficam no web
export const ARTICLE_CATEGORIES = [
  "decisions",
  "versioning",
  "security",
  "guides",
  "open_source",
] as const;

export type ArticleCategory = (typeof ARTICLE_CATEGORIES)[number];

export const ARTICLE_STATUSES = ["draft", "published"] as const;

export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const articles = pgTable(
  "articles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // restrict: apagar um usuário não pode sumir com conteúdo publicado
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    summary: text("summary").notNull().default(""),
    category: text("category", { enum: ARTICLE_CATEGORIES }).notNull(),
    // markdown de outras pessoas: sanitizar ao exibir
    body: text("body").notNull().default(""),
    status: text("status", { enum: ARTICLE_STATUSES })
      .notNull()
      .default("draft"),
    // data da primeira publicação; continua preenchida se voltar a rascunho
    publishedAt: timestamp("published_at", { withTimezone: true }),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    check(
      "articles_category_valid",
      sql`${table.category} IN ('decisions', 'versioning', 'security', 'guides', 'open_source')`,
    ),
    check(
      "articles_status_valid",
      sql`${table.status} IN ('draft', 'published')`,
    ),
    check(
      "articles_published_complete",
      sql`${table.status} <> 'published' OR (${table.publishedAt} IS NOT NULL AND ${table.summary} <> '' AND ${table.body} <> '')`,
    ),
  ],
);
