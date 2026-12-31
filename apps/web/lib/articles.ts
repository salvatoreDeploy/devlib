// Nomes e formatos dos artigos do blog. A API guarda só os identificadores
// (packages/db, ARTICLE_CATEGORIES e ARTICLE_STATUSES).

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

const CATEGORY_LABELS: Record<ArticleCategory, string> = {
  decisions: "Decisões técnicas",
  versioning: "Versionamento",
  security: "Segurança",
  guides: "Guias práticos",
  open_source: "Open source",
};

const STATUS_LABELS: Record<ArticleStatus, string> = {
  draft: "Rascunho",
  published: "Publicado",
};

const MONTHS = [
  "jan",
  "fev",
  "mar",
  "abr",
  "mai",
  "jun",
  "jul",
  "ago",
  "set",
  "out",
  "nov",
  "dez",
];

export function articleCategoryLabel(category: ArticleCategory): string {
  return CATEGORY_LABELS[category];
}

export function articleStatusLabel(status: ArticleStatus): string {
  return STATUS_LABELS[status];
}

// "hoje" ou "12 set 2026", no fuso de quem lê
export function formatArticleDate(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);

  if (date.toDateString() === now.toDateString()) {
    return "hoje";
  }
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}
