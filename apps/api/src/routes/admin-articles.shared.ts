import type { FastifyRequest } from "fastify";
import { z } from "zod";
import {
  ARTICLE_CATEGORIES,
  ARTICLE_STATUSES,
  createDb,
  getDatabaseUrl,
} from "@devlib/db";
import type { AuthConfig } from "../config/env";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import { createRequireRoleMiddleware } from "../middleware/require-role";
import { createArticlesRepository } from "../repositories/articles.repository";
import {
  createUsersRepository,
  type UsersRepository,
} from "../repositories/users.repository";
import {
  ArticleIncompleteError,
  ArticleNotFoundError,
  ArticleSlugAlreadyExistsError,
  ArticleSlugLockedError,
  type ArticleActor,
  type ArticlesRepository,
} from "../services/articles.service";
import { isValidSlug, SLUG_MAX_LENGTH } from "../services/slug";

// O que as sete rotas de /admin/articles têm em comum: formatos, acesso e erros.

export const ARTICLE_TITLE_MAX_LENGTH = 200;
export const ARTICLE_SUMMARY_MAX_LENGTH = 300;
export const ARTICLE_BODY_MAX_LENGTH = 100_000;

export type AdminArticlesRouteOptions = {
  articlesRepository?: ArticlesRepository;
  usersRepository?: UsersRepository;
  authConfig?: AuthConfig;
};

export const articleParamsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) do artigo."),
});

export const articleTitleSchema = z
  .string()
  .trim()
  .min(1, "O título é obrigatório")
  .max(
    ARTICLE_TITLE_MAX_LENGTH,
    `O título deve ter no máximo ${ARTICLE_TITLE_MAX_LENGTH} caracteres`,
  )
  .describe("Título do artigo.");

export const articleCategorySchema = z
  .enum(ARTICLE_CATEGORIES)
  .describe("Categoria do artigo.");

export const articleSlugSchema = z
  .string()
  .refine(isValidSlug, {
    message: `O endereço aceita letras minúsculas sem acento, números e hífens entre eles, até ${SLUG_MAX_LENGTH} caracteres`,
  })
  .describe("Endereço do artigo na URL (ex: guia-de-orm).");

export const articleSummarySchema = z
  .string()
  .trim()
  .max(
    ARTICLE_SUMMARY_MAX_LENGTH,
    `O resumo deve ter no máximo ${ARTICLE_SUMMARY_MAX_LENGTH} caracteres`,
  )
  .describe("Resumo mostrado na listagem. Obrigatório só para publicar.");

// sem trim: no markdown, espaço no começo da linha tem significado
export const articleBodySchema = z
  .string()
  .max(
    ARTICLE_BODY_MAX_LENGTH,
    `O corpo deve ter no máximo ${ARTICLE_BODY_MAX_LENGTH} caracteres`,
  )
  .describe("Corpo em markdown. Obrigatório só para publicar.");

export const articleListItemSchema = z.object({
  id: z.string().describe("Identificador (UUID) do artigo."),
  title: z.string().describe("Título do artigo."),
  slug: z.string().describe("Endereço do artigo na URL."),
  summary: z.string().describe("Resumo, ou vazio."),
  category: z.enum(ARTICLE_CATEGORIES).describe("Categoria do artigo."),
  status: z.enum(ARTICLE_STATUSES).describe("Rascunho ou publicado."),
  publishedAt: z
    .date()
    .nullable()
    .describe(
      "Data/hora da primeira publicação, ou null se nunca foi publicado. Continua preenchida ao despublicar.",
    ),
  createdAt: z.date().describe("Data/hora de criação."),
  updatedAt: z.date().describe("Data/hora da última alteração."),
});

export const articleSchema = articleListItemSchema.extend({
  authorId: z.string().describe("Identificador (UUID) do autor."),
  body: z.string().describe("Corpo em markdown, ou vazio."),
});

export const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export const accessErrorResponses = {
  401: errorResponseSchema.describe(
    "Token ausente ou inválido, ou conta que não existe mais.",
  ),
  403: errorResponseSchema.describe("O usuário não é author nem admin."),
};

export const notFoundResponse = {
  404: errorResponseSchema.describe(
    "Artigo não encontrado, ou de outro autor (para quem não é admin).",
  ),
};

export function createAdminArticlesContext(opts: AdminArticlesRouteOptions) {
  let articlesRepository = opts.articlesRepository;
  let usersRepository = opts.usersRepository;

  function getUsersRepository(): UsersRepository {
    usersRepository ??= createUsersRepository(createDb(getDatabaseUrl()));
    return usersRepository;
  }

  return {
    getArticlesRepository(): ArticlesRepository {
      articlesRepository ??= createArticlesRepository(
        createDb(getDatabaseUrl()),
      );
      return articlesRepository;
    },
    preHandler: [
      createAuthenticateMiddleware(opts.authConfig),
      createRequireRoleMiddleware(["author", "admin"], getUsersRepository),
    ],
  };
}

export function actorOf({ user }: FastifyRequest): ArticleActor {
  // o requireRole sempre preenche; sem papel, vale o acesso mais restrito
  return { id: user.id, role: user.role ?? "user" };
}

export function articleErrorStatus(error: unknown): 404 | 409 {
  if (error instanceof ArticleNotFoundError) {
    return 404;
  }
  if (
    error instanceof ArticleSlugAlreadyExistsError ||
    error instanceof ArticleSlugLockedError ||
    error instanceof ArticleIncompleteError
  ) {
    return 409;
  }
  throw error;
}
