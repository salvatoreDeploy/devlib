import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { publishArticle } from "../services/articles.service";
import {
  accessErrorResponses,
  actorOf,
  articleErrorStatus,
  articleParamsSchema,
  articleSchema,
  createAdminArticlesContext,
  errorResponseSchema,
  notFoundResponse,
  type AdminArticlesRouteOptions,
} from "./admin-articles.shared";

export const adminArticlesPublishRoute: FastifyPluginAsyncZod<
  AdminArticlesRouteOptions
> = async (app, opts) => {
  const { getArticlesRepository, preHandler } =
    createAdminArticlesContext(opts);

  app.post(
    "/admin/articles/:id/publish",
    {
      preHandler,
      schema: {
        tags: ["Artigos (admin)"],
        summary: "Publica um artigo",
        description:
          "Exige resumo e corpo (409). A primeira publicação grava a data e fixa o slug; publicar de novo mantém a data original.",
        security: [{ bearerAuth: [] }],
        params: articleParamsSchema,
        response: {
          200: articleSchema.describe("Artigo publicado."),
          ...accessErrorResponses,
          ...notFoundResponse,
          409: errorResponseSchema.describe("Falta o resumo ou o corpo."),
        },
      },
    },
    async (request, reply) => {
      try {
        const article = await publishArticle(getArticlesRepository(), {
          actor: actorOf(request),
          articleId: request.params.id,
        });
        return reply.status(200).send(article);
      } catch (error) {
        return reply
          .status(articleErrorStatus(error))
          .send({ error: (error as Error).message });
      }
    },
  );
};
