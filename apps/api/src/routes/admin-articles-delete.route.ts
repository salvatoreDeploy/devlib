import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  ArticleNotFoundError,
  deleteArticle,
} from "../services/articles.service";
import {
  accessErrorResponses,
  actorOf,
  articleParamsSchema,
  createAdminArticlesContext,
  notFoundResponse,
  type AdminArticlesRouteOptions,
} from "./admin-articles.shared";

export const adminArticlesDeleteRoute: FastifyPluginAsyncZod<
  AdminArticlesRouteOptions
> = async (app, opts) => {
  const { getArticlesRepository, preHandler } =
    createAdminArticlesContext(opts);

  app.delete(
    "/admin/articles/:id",
    {
      preHandler,
      schema: {
        tags: ["Artigos (admin)"],
        summary: "Exclui um artigo",
        description:
          "Exclusão definitiva, inclusive de artigo publicado. O author só exclui os próprios.",
        security: [{ bearerAuth: [] }],
        params: articleParamsSchema,
        response: {
          204: z.null().describe("Artigo excluído, sem corpo."),
          ...accessErrorResponses,
          ...notFoundResponse,
        },
      },
    },
    async (request, reply) => {
      try {
        await deleteArticle(getArticlesRepository(), {
          actor: actorOf(request),
          articleId: request.params.id,
        });
        return reply.status(204).send(null);
      } catch (error) {
        if (error instanceof ArticleNotFoundError) {
          return reply.status(404).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
