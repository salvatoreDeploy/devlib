import { and, asc, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import {
  articles,
  users,
  type ArticleCategory,
  type createDb,
} from "@devlib/db";
import { escapeLike } from "./escape-like";

export type DbClient = ReturnType<typeof createDb>;

const WORDS_PER_MINUTE = 200;

export type PublicArticleListRecord = {
  title: string;
  slug: string;
  summary: string;
  category: ArticleCategory;
  publishedAt: Date;
  readingMinutes: number;
  author: { name: string | null; avatarUrl: string | null };
};

export type PublicArticleRecord = PublicArticleListRecord & { body: string };

export type PublicArticleFilters = { q?: string; category?: ArticleCategory };

export type PublicArticlesRepository = {
  countArticles(filters: PublicArticleFilters): Promise<number>;
  listArticles(
    filters: PublicArticleFilters,
    page: { limit: number; offset: number },
  ): Promise<PublicArticleListRecord[]>;
  // categorias sem artigo publicado não vêm
  countByCategory(): Promise<{ category: ArticleCategory; total: number }[]>;
  findBySlug(slug: string): Promise<PublicArticleRecord | undefined>;
};

// toda consulta deste arquivo passa por aqui: rascunho nunca é público
const isPublished = eq(articles.status, "published");

function matches({ q, category }: PublicArticleFilters) {
  const pattern = q ? `%${escapeLike(q)}%` : undefined;

  return and(
    isPublished,
    pattern
      ? or(ilike(articles.title, pattern), ilike(articles.summary, pattern))
      : undefined,
    category ? eq(articles.category, category) : undefined,
  );
}

// só campos públicos: sem ids, e do autor só nome e foto (nunca o e-mail)
const publicColumns = {
  title: articles.title,
  slug: articles.slug,
  summary: articles.summary,
  category: articles.category,
  // o CHECK articles_published_complete garante a data nos publicados
  publishedAt: sql<Date>`${articles.publishedAt}`.mapWith(articles.publishedAt),
  // calculado no banco pra lista não trazer os corpos
  readingMinutes: sql<number>`greatest(1, ceil(regexp_count(${articles.body}, '\\S+') / ${sql.raw(`${WORDS_PER_MINUTE}.0`)}))::int`,
  author: { name: users.name, avatarUrl: users.avatarUrl },
};

export function createPublicArticlesRepository(
  db: DbClient,
): PublicArticlesRepository {
  return {
    async countArticles(filters) {
      const [row] = await db
        .select({ total: count() })
        .from(articles)
        .where(matches(filters));

      return row.total;
    },

    async listArticles(filters, { limit, offset }) {
      return db
        .select(publicColumns)
        .from(articles)
        .innerJoin(users, eq(articles.authorId, users.id))
        .where(matches(filters))
        .orderBy(desc(articles.publishedAt), asc(articles.id))
        .limit(limit)
        .offset(offset);
    },

    async countByCategory() {
      return db
        .select({ category: articles.category, total: count() })
        .from(articles)
        .where(isPublished)
        .groupBy(articles.category);
    },

    async findBySlug(slug) {
      const rows = await db
        .select({ ...publicColumns, body: articles.body })
        .from(articles)
        .innerJoin(users, eq(articles.authorId, users.id))
        .where(and(isPublished, eq(articles.slug, slug)))
        .limit(1);

      return rows[0];
    },
  };
}
