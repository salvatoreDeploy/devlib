import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import {
  ArticleNotFoundError,
  unpublishArticle,
} from "../services/articles.service";
import {
  accessErrorResponses,
  actorOf,
  articleParamsSchema,
  articleSchema,
  createAdminArticlesContext,
  notFoundResponse,
  type AdminArticlesRouteOptions,
} from "./admin-articles.shared";

export const adminArticlesUnpublishRoute: FastifyPluginAsyncZod<
  AdminArticlesRouteOptions
> = async (app, opts) => {
  const { getArticlesRepository, preHandler } =
    createAdminArticlesContext(opts);

  app.post(
    "/admin/articles/:id/unpublish",
    {
      preHandler,
      schema: {
        tags: ["Artigos (admin)"],
        summary: "Volta um artigo para rascunho",
        description:
          "Tira o artigo do ar. A data da primeira publicação e o slug continuam os mesmos.",
        security: [{ bearerAuth: [] }],
        params: articleParamsSchema,
        response: {
          200: articleSchema.describe("Artigo de volta a rascunho."),
          ...accessErrorResponses,
          ...notFoundResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        const article = await unpublishArticle(getArticlesRepository(), {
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
