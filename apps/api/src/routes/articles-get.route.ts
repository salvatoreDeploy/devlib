import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createDb, getDatabaseUrl } from "@devlib/db";
import {
  getPublicArticle,
  PublicArticleNotFoundError,
  type PublicArticlesRepository,
} from "../services/public-articles.service";
import { createPublicArticlesRepository } from "../repositories/public-articles.repository";
import {
  publicArticleSchema,
  type PublicArticlesRouteOptions,
} from "./articles-list.route";

const paramsSchema = z.object({
  slug: z.string().min(1).describe("Endereço do artigo (ex: guia-de-orm)."),
});

const articleSchema = publicArticleSchema.extend({
  body: z
    .string()
    .describe(
      "Corpo em markdown, como o autor escreveu. Sanitizar antes de exibir como HTML.",
    ),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export const articlesGetRoute: FastifyPluginAsyncZod<
  PublicArticlesRouteOptions
> = async (app, opts) => {
  let repository = opts.publicArticlesRepository;

  function getRepository(): PublicArticlesRepository {
    repository ??= createPublicArticlesRepository(createDb(getDatabaseUrl()));
    return repository;
  }

  app.get(
    "/articles/:slug",
    {
      schema: {
        tags: ["Blog"],
        summary: "Abre um artigo publicado",
        description:
          "Pública, sem login. Rascunho, despublicado e inexistente dão a mesma resposta 404.",
        params: paramsSchema,
        response: {
          200: articleSchema.describe("Artigo."),
          404: errorResponseSchema.describe("Nenhum artigo publicado."),
        },
      },
    },
    async (request, reply) => {
      try {
        const article = await getPublicArticle(
          getRepository(),
          request.params.slug,
        );
        return reply.status(200).send(article);
      } catch (error) {
        if (error instanceof PublicArticleNotFoundError) {
          return reply.status(404).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
