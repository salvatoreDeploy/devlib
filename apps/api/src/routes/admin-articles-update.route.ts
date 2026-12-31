import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { updateArticle } from "../services/articles.service";
import {
  accessErrorResponses,
  actorOf,
  articleBodySchema,
  articleCategorySchema,
  articleErrorStatus,
  articleParamsSchema,
  articleSchema,
  articleSlugSchema,
  articleSummarySchema,
  articleTitleSchema,
  createAdminArticlesContext,
  errorResponseSchema,
  notFoundResponse,
  type AdminArticlesRouteOptions,
} from "./admin-articles.shared";

const bodySchema = z
  .object({
    title: articleTitleSchema.optional(),
    category: articleCategorySchema.optional(),
    slug: articleSlugSchema.optional(),
    summary: articleSummarySchema.optional(),
    body: articleBodySchema.optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Envie ao menos um campo pra editar",
  });

export const adminArticlesUpdateRoute: FastifyPluginAsyncZod<
  AdminArticlesRouteOptions
> = async (app, opts) => {
  const { getArticlesRepository, preHandler } =
    createAdminArticlesContext(opts);

  app.patch(
    "/admin/articles/:id",
    {
      preHandler,
      schema: {
        tags: ["Artigos (admin)"],
        summary: "Edita um artigo",
        description:
          "Grava só os campos enviados. O slug não muda depois da primeira publicação, e um artigo publicado não pode ficar sem resumo ou corpo (409). Publicar e despublicar têm rotas próprias.",
        security: [{ bearerAuth: [] }],
        params: articleParamsSchema,
        body: bodySchema,
        response: {
          200: articleSchema.describe("Artigo editado."),
          ...accessErrorResponses,
          ...notFoundResponse,
          400: errorResponseSchema.describe(
            "Dados inválidos ou nenhum campo enviado.",
          ),
          409: errorResponseSchema.describe(
            "Slug em uso ou já fixado, ou publicado que ficaria incompleto.",
          ),
        },
      },
    },
    async (request, reply) => {
      try {
        const article = await updateArticle(getArticlesRepository(), {
          actor: actorOf(request),
          articleId: request.params.id,
          data: request.body,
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
