import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  ArticleSlugAlreadyExistsError,
  createArticle,
} from "../services/articles.service";
import {
  accessErrorResponses,
  actorOf,
  articleBodySchema,
  articleCategorySchema,
  articleSchema,
  articleSlugSchema,
  articleSummarySchema,
  articleTitleSchema,
  createAdminArticlesContext,
  errorResponseSchema,
  type AdminArticlesRouteOptions,
} from "./admin-articles.shared";

const bodySchema = z.object({
  title: articleTitleSchema,
  category: articleCategorySchema,
  slug: articleSlugSchema.optional(),
  summary: articleSummarySchema.optional(),
  body: articleBodySchema.optional(),
});

export const adminArticlesCreateRoute: FastifyPluginAsyncZod<
  AdminArticlesRouteOptions
> = async (app, opts) => {
  const { getArticlesRepository, preHandler } =
    createAdminArticlesContext(opts);

  app.post(
    "/admin/articles",
    {
      preHandler,
      schema: {
        tags: ["Artigos (admin)"],
        summary: "Cria um rascunho de artigo",
        description:
          "Para author e admin; quem cria é o autor. Sem slug, ele é gerado do título e ganha um número se já existir. Um slug escolhido que já existe responde 409.",
        security: [{ bearerAuth: [] }],
        body: bodySchema,
        response: {
          201: articleSchema.describe("Rascunho criado."),
          400: errorResponseSchema.describe("Dados inválidos."),
          ...accessErrorResponses,
          409: errorResponseSchema.describe("O slug escolhido já existe."),
        },
      },
    },
    async (request, reply) => {
      try {
        const article = await createArticle(getArticlesRepository(), {
          actor: actorOf(request),
          data: request.body,
        });
        return reply.status(201).send(article);
      } catch (error) {
        if (error instanceof ArticleSlugAlreadyExistsError) {
          return reply.status(409).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
