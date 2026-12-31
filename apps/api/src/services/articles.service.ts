import type { ArticleCategory, ArticleStatus, UserRole } from "@devlib/db";
import type {
  ArticleFilters,
  ArticleListRecord,
  ArticleRecord,
  ArticlesRepository,
} from "../repositories/articles.repository";
import {
  PG_CHECK_VIOLATION,
  PG_UNIQUE_VIOLATION,
  pgErrorCode,
} from "../repositories/pg-errors";
import { nextAvailableSlug, slugify } from "./slug";

export type { ArticleListRecord, ArticleRecord, ArticlesRepository };

export const ARTICLES_PAGE_SIZE = 10;

// cada tentativa perdida é um artigo gravado por outra requisição
const MAX_SLUG_ATTEMPTS = 10;

// quem faz a ação: admin mexe em todos, os demais só nos próprios
export type ArticleActor = { id: string; role: UserRole };

export class ArticleNotFoundError extends Error {
  constructor() {
    super("Artigo não encontrado");
    this.name = "ArticleNotFoundError";
  }
}

export class ArticleSlugAlreadyExistsError extends Error {
  constructor(slug: string) {
    super(`Já existe um artigo com o endereço "${slug}"`);
    this.name = "ArticleSlugAlreadyExistsError";
  }
}

export class ArticleSlugLockedError extends Error {
  constructor() {
    super("O endereço não pode mudar depois da primeira publicação");
    this.name = "ArticleSlugLockedError";
  }
}

export class ArticleIncompleteError extends Error {
  constructor() {
    super("Um artigo publicado precisa de resumo e corpo");
    this.name = "ArticleIncompleteError";
  }
}

export type CreateArticleInput = {
  actor: ArticleActor;
  data: {
    title: string;
    category: ArticleCategory;
    slug?: string;
    summary?: string;
    body?: string;
  };
};

export async function createArticle(
  repository: ArticlesRepository,
  { actor, data }: CreateArticleInput,
): Promise<ArticleRecord> {
  if (data.slug) {
    try {
      return await repository.insertArticle({
        ...data,
        slug: data.slug,
        authorId: actor.id,
      });
    } catch (error) {
      throw translateSlugError(error, data.slug);
    }
  }

  const base = slugify(data.title);

  for (let attempt = 1; ; attempt++) {
    const slug = nextAvailableSlug(
      base,
      await repository.findSlugsStartingWith(base),
    );
    try {
      return await repository.insertArticle({
        ...data,
        slug,
        authorId: actor.id,
      });
    } catch (error) {
      // corrida: outro artigo ficou com o slug entre a consulta e o insert
      if (
        pgErrorCode(error) !== PG_UNIQUE_VIOLATION ||
        attempt === MAX_SLUG_ATTEMPTS
      ) {
        throw translateSlugError(error, slug);
      }
    }
  }
}

export type ListArticlesInput = {
  actor: ArticleActor;
  q?: string;
  status?: ArticleStatus;
  page: number;
};

export async function listArticles(
  repository: ArticlesRepository,
  { actor, q, status, page }: ListArticlesInput,
) {
  const filters: ArticleFilters = {
    authorId: actor.role === "admin" ? undefined : actor.id,
    q,
    status,
  };
  const total = await repository.countArticles(filters);
  // página além da última: devolve a última, como no catálogo
  const lastPage = Math.max(1, Math.ceil(total / ARTICLES_PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const items = await repository.listArticles(filters, {
    limit: ARTICLES_PAGE_SIZE,
    offset: (currentPage - 1) * ARTICLES_PAGE_SIZE,
  });

  return { items, total, page: currentPage, pageSize: ARTICLES_PAGE_SIZE };
}

export type ArticleInput = { actor: ArticleActor; articleId: string };

export async function getArticle(
  repository: ArticlesRepository,
  { actor, articleId }: ArticleInput,
): Promise<ArticleRecord> {
  const article = await repository.findArticleById(articleId);

  // artigo de outro autor responde igual a inexistente
  if (!article || (actor.role !== "admin" && article.authorId !== actor.id)) {
    throw new ArticleNotFoundError();
  }

  return article;
}

export type UpdateArticleInput = ArticleInput & {
  data: {
    title?: string;
    category?: ArticleCategory;
    slug?: string;
    summary?: string;
    body?: string;
  };
};

export async function updateArticle(
  repository: ArticlesRepository,
  { actor, articleId, data }: UpdateArticleInput,
): Promise<ArticleRecord> {
  const article = await getArticle(repository, { actor, articleId });

  if (data.slug && data.slug !== article.slug && article.publishedAt) {
    throw new ArticleSlugLockedError();
  }

  if (article.status === "published") {
    assertComplete({ ...article, ...withoutUndefined(data) });
  }

  try {
    return await save(repository, articleId, data);
  } catch (error) {
    throw translateSlugError(error, data.slug ?? article.slug);
  }
}

export async function publishArticle(
  repository: ArticlesRepository,
  { actor, articleId }: ArticleInput,
  now: Date = new Date(),
): Promise<ArticleRecord> {
  const article = await getArticle(repository, { actor, articleId });
  assertComplete(article);

  return save(repository, articleId, {
    status: "published",
    // republicar mantém a data original
    publishedAt: article.publishedAt ?? now,
  });
}

export async function unpublishArticle(
  repository: ArticlesRepository,
  { actor, articleId }: ArticleInput,
): Promise<ArticleRecord> {
  await getArticle(repository, { actor, articleId });

  return save(repository, articleId, { status: "draft" });
}

export async function deleteArticle(
  repository: ArticlesRepository,
  { actor, articleId }: ArticleInput,
): Promise<void> {
  await getArticle(repository, { actor, articleId });
  await repository.deleteArticle(articleId);
}

async function save(
  repository: ArticlesRepository,
  articleId: string,
  data: Parameters<ArticlesRepository["updateArticle"]>[1],
): Promise<ArticleRecord> {
  let updated: ArticleRecord | undefined;
  try {
    updated = await repository.updateArticle(articleId, data);
  } catch (error) {
    // corrida: publicaram ou esvaziaram o artigo entre a leitura e a gravação.
    // Categoria e situação já chegam válidas, então o CHECK violado só pode
    // ser o de publicado incompleto
    if (pgErrorCode(error) === PG_CHECK_VIOLATION) {
      throw new ArticleIncompleteError();
    }
    throw error;
  }

  // excluído por outra requisição entre a leitura e a gravação
  if (!updated) {
    throw new ArticleNotFoundError();
  }

  return updated;
}

function assertComplete({ summary, body }: { summary: string; body: string }) {
  if (!summary.trim() || !body.trim()) {
    throw new ArticleIncompleteError();
  }
}

function withoutUndefined<T extends object>(data: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(data).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

// slug é o único campo único da tabela
function translateSlugError(error: unknown, slug: string): unknown {
  return pgErrorCode(error) === PG_UNIQUE_VIOLATION
    ? new ArticleSlugAlreadyExistsError(slug)
    : error;
}
