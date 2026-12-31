import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { ARTICLE_STATUSES } from "@devlib/db";
import { listArticles } from "../services/articles.service";
import {
  accessErrorResponses,
  actorOf,
  articleListItemSchema,
  createAdminArticlesContext,
  errorResponseSchema,
  type AdminArticlesRouteOptions,
} from "./admin-articles.shared";

const listQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(
      "Trecho do título (sem diferenciar maiúsculas). Vazio ou só espaços é ignorado.",
    ),
  status: z
    .enum(ARTICLE_STATUSES)
    .optional()
    .describe("Só rascunhos ou só publicados. Omitido, traz os dois."),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .describe(
      "Página (1-based, 10 itens por página). Além da última, responde a última.",
    ),
});

const listResponseSchema = z.object({
  items: z
    .array(
      articleListItemSchema.extend({
        author: z
          .object({
            id: z.string().describe("Identificador (UUID) do autor."),
            name: z.string().nullable().describe("Nome do autor, ou null."),
            email: z.string().describe("E-mail do autor."),
          })
          .describe("Autor do artigo."),
      }),
    )
    .describe(
      "Artigos da página, do alterado mais recentemente pro mais antigo.",
    ),
  total: z
    .number()
    .int()
    .describe("Total de artigos com os filtros aplicados."),
  page: z.number().int().describe("Página devolvida."),
  pageSize: z.number().int().describe("Itens por página."),
});

export const adminArticlesListRoute: FastifyPluginAsyncZod<
  AdminArticlesRouteOptions
> = async (app, opts) => {
  const { getArticlesRepository, preHandler } =
    createAdminArticlesContext(opts);

  app.get(
    "/admin/articles",
    {
      preHandler,
      schema: {
        tags: ["Artigos (admin)"],
        summary: "Lista os artigos",
        description:
          "O author vê só os próprios; o admin, os de todos. Traz rascunhos e publicados, sem o corpo.",
        security: [{ bearerAuth: [] }],
        querystring: listQuerySchema,
        response: {
          200: listResponseSchema.describe("Página de artigos."),
          400: errorResponseSchema.describe("Filtro ou página inválidos."),
          ...accessErrorResponses,
        },
      },
    },
    async (request, reply) => {
      const result = await listArticles(getArticlesRepository(), {
        actor: actorOf(request),
        ...request.query,
      });
      return reply.status(200).send(result);
    },
  );
};
