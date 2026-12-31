// Busca, status e página da lista de artigos do painel — aplicados no servidor
// (GET /admin/articles). Estado na URL: ?q=&status=&page=
import type { AdminArticlesParams } from "./api/admin-articles";
import { ARTICLE_STATUSES, type ArticleStatus } from "./articles";

export type AdminArticlesFilters = {
  q: string;
  status: ArticleStatus | null;
  page: number;
};

export const DEFAULT_ADMIN_ARTICLES_FILTERS: AdminArticlesFilters = {
  q: "",
  status: null,
  page: 1,
};

type SearchParamsLike = { get(name: string): string | null };

export function parseAdminArticlesFilters(
  params: SearchParamsLike,
): AdminArticlesFilters {
  const status = params.get("status");
  const page = Number(params.get("page"));

  return {
    q: params.get("q") ?? "",
    status: ARTICLE_STATUSES.find((option) => option === status) ?? null,
    page: Number.isInteger(page) && page >= 1 ? page : 1,
  };
}

export function toAdminArticlesSearchString(
  filters: AdminArticlesFilters,
): string {
  const params = new URLSearchParams();

  // q como digitado (sem trim), mesmo motivo da Home
  if (filters.q.trim()) params.set("q", filters.q);
  if (filters.status) params.set("status", filters.status);
  if (filters.page > 1) params.set("page", String(filters.page));

  return params.toString();
}

export function hasActiveAdminArticlesFilters(
  filters: AdminArticlesFilters,
): boolean {
  return Boolean(filters.q.trim() || filters.status);
}

export function toAdminArticlesParams(
  filters: AdminArticlesFilters,
): AdminArticlesParams {
  const q = filters.q.trim();

  return {
    ...(q && { q }),
    ...(filters.status && { status: filters.status }),
    page: filters.page,
  };
}
