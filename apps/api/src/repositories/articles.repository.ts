import { and, asc, count, desc, eq, ilike, like } from "drizzle-orm";
import {
  articles,
  users,
  type ArticleCategory,
  type ArticleStatus,
  type createDb,
} from "@devlib/db";
import { escapeLike } from "./escape-like";

export type DbClient = ReturnType<typeof createDb>;

export type ArticleRecord = {
  id: string;
  authorId: string;
  title: string;
  slug: string;
  summary: string;
  category: ArticleCategory;
  body: string;
  status: ArticleStatus;
  publishedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
};

// sem o corpo, que pode ser longo, e com o autor pra quem lista os de todos
export type ArticleListRecord = Omit<ArticleRecord, "authorId" | "body"> & {
  author: { id: string; name: string | null; email: string };
};

export type ArticleFilters = {
  authorId?: string;
  q?: string;
  status?: ArticleStatus;
};

export type ArticlesRepository = {
  findSlugsStartingWith(prefix: string): Promise<string[]>;
  insertArticle(data: {
    authorId: string;
    title: string;
    slug: string;
    category: ArticleCategory;
    summary?: string;
    body?: string;
  }): Promise<ArticleRecord>;
  findArticleById(id: string): Promise<ArticleRecord | undefined>;
  updateArticle(
    id: string,
    data: {
      title?: string;
      slug?: string;
      category?: ArticleCategory;
      summary?: string;
      body?: string;
      status?: ArticleStatus;
      publishedAt?: Date;
    },
  ): Promise<ArticleRecord | undefined>;
  deleteArticle(id: string): Promise<void>;
  countArticles(filters: ArticleFilters): Promise<number>;
  listArticles(
    filters: ArticleFilters,
    page: { limit: number; offset: number },
  ): Promise<ArticleListRecord[]>;
};

function matches({ authorId, q, status }: ArticleFilters) {
  return and(
    authorId ? eq(articles.authorId, authorId) : undefined,
    q ? ilike(articles.title, `%${escapeLike(q)}%`) : undefined,
    status ? eq(articles.status, status) : undefined,
  );
}

export function createArticlesRepository(db: DbClient): ArticlesRepository {
  return {
    async findSlugsStartingWith(prefix) {
      const rows = await db
        .select({ slug: articles.slug })
        .from(articles)
        .where(like(articles.slug, `${escapeLike(prefix)}%`));

      return rows.map((row) => row.slug);
    },

    async insertArticle(data) {
      const rows = await db.insert(articles).values(data).returning();

      return rows[0];
    },

    async findArticleById(id) {
      const rows = await db
        .select()
        .from(articles)
        .where(eq(articles.id, id))
        .limit(1);

      return rows[0];
    },

    async updateArticle(id, data) {
      const rows = await db
        .update(articles)
        .set({ ...data, updatedAt: new Date() })
        .where(eq(articles.id, id))
        .returning();

      return rows[0];
    },

    async deleteArticle(id) {
      await db.delete(articles).where(eq(articles.id, id));
    },

    async countArticles(filters) {
      const [row] = await db
        .select({ total: count() })
        .from(articles)
        .where(matches(filters));

      return row.total;
    },

    async listArticles(filters, { limit, offset }) {
      return db
        .select({
          id: articles.id,
          title: articles.title,
          slug: articles.slug,
          summary: articles.summary,
          category: articles.category,
          status: articles.status,
          publishedAt: articles.publishedAt,
          createdAt: articles.createdAt,
          updatedAt: articles.updatedAt,
          author: { id: users.id, name: users.name, email: users.email },
        })
        .from(articles)
        .innerJoin(users, eq(articles.authorId, users.id))
        .where(matches(filters))
        .orderBy(desc(articles.updatedAt), asc(articles.id))
        .limit(limit)
        .offset(offset);
    },
  };
}
