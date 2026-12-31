import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { ArticleNotFoundError, getArticle } from "../services/articles.service";
import {
  accessErrorResponses,
  actorOf,
  articleParamsSchema,
  articleSchema,
  createAdminArticlesContext,
  notFoundResponse,
  type AdminArticlesRouteOptions,
} from "./admin-articles.shared";

export const adminArticlesGetRoute: FastifyPluginAsyncZod<
  AdminArticlesRouteOptions
> = async (app, opts) => {
  const { getArticlesRepository, preHandler } =
    createAdminArticlesContext(opts);

  app.get(
    "/admin/articles/:id",
    {
      preHandler,
      schema: {
        tags: ["Artigos (admin)"],
        summary: "Abre um artigo",
        description:
          "Artigo completo, com o corpo, rascunho ou publicado. O author só abre os próprios.",
        security: [{ bearerAuth: [] }],
        params: articleParamsSchema,
        response: {
          200: articleSchema.describe("Artigo."),
          ...accessErrorResponses,
          ...notFoundResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const article = await getArticle(getArticlesRepository(), {
          actor: actorOf(request),
          articleId: request.params.id,
        });
        return reply.status(200).send(article);
      } catch (error) {
        if (error instanceof ArticleNotFoundError) {
          return reply.status(404).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
