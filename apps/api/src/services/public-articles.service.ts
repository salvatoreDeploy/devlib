import { ARTICLE_CATEGORIES, type ArticleCategory } from "@devlib/db";
import type {
  PublicArticleRecord,
  PublicArticlesRepository,
} from "../repositories/public-articles.repository";
import { isValidSlug } from "./slug";

export type { PublicArticlesRepository };

export const PUBLIC_ARTICLES_PAGE_SIZE = 10;

export class PublicArticleNotFoundError extends Error {
  constructor() {
    super("Artigo não encontrado");
    this.name = "PublicArticleNotFoundError";
  }
}

export type ListPublicArticlesInput = {
  q?: string;
  category?: ArticleCategory;
  page: number;
};

export async function listPublicArticles(
  repository: PublicArticlesRepository,
  { q, category, page }: ListPublicArticlesInput,
) {
  const filters = { q, category };
  const [total, counts] = await Promise.all([
    repository.countArticles(filters),
    repository.countByCategory(),
  ]);
  // página além da última: devolve a última, como no catálogo
  const lastPage = Math.max(1, Math.ceil(total / PUBLIC_ARTICLES_PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const items = await repository.listArticles(filters, {
    limit: PUBLIC_ARTICLES_PAGE_SIZE,
    offset: (currentPage - 1) * PUBLIC_ARTICLES_PAGE_SIZE,
  });

  return {
    items,
    total,
    page: currentPage,
    pageSize: PUBLIC_ARTICLES_PAGE_SIZE,
    // todos os publicados, sem busca nem filtro: é a lateral do blog
    categories: ARTICLE_CATEGORIES.map((name) => ({
      category: name,
      total: counts.find((row) => row.category === name)?.total ?? 0,
    })),
  };
}

export async function getPublicArticle(
  repository: PublicArticlesRepository,
  slug: string,
): Promise<PublicArticleRecord> {
  const article = isValidSlug(slug)
    ? await repository.findBySlug(slug)
    : undefined;

  if (!article) {
    throw new PublicArticleNotFoundError();
  }

  return article;
}
