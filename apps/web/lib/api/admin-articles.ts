import type { ArticleCategory, ArticleStatus } from "../articles";
import { authenticatedFetch } from "./http-client";

export type AdminArticleListItem = {
  id: string;
  title: string;
  slug: string;
  summary: string;
  category: ArticleCategory;
  status: ArticleStatus;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  author: { id: string; name: string | null; email: string };
};

export type AdminArticlesPage = {
  items: AdminArticleListItem[];
  total: number;
  page: number;
  pageSize: number;
};

export type AdminArticlesParams = {
  q?: string;
  status?: ArticleStatus;
  page?: number;
};

export class GetAdminArticlesError extends Error {}

// o author recebe só os próprios artigos; o admin, os de todos
export async function getAdminArticles(
  params: AdminArticlesParams,
): Promise<AdminArticlesPage> {
  const query = new URLSearchParams();
  for (const key of ["q", "status", "page"] as const) {
    const value = params[key];
    if (value !== undefined && value !== "") {
      query.set(key, String(value));
    }
  }
  const search = query.toString();

  const response = await authenticatedFetch(
    search ? `/admin/articles?${search}` : "/admin/articles",
  );

  const body = await response.json();

  if (!response.ok) {
    throw new GetAdminArticlesError(
      body.error ?? "Não foi possível buscar os artigos",
    );
  }

  return body;
}
