import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { ARTICLE_CATEGORIES, createDb, getDatabaseUrl } from "@devlib/db";
import {
  listPublicArticles,
  type PublicArticlesRepository,
} from "../services/public-articles.service";
import { createPublicArticlesRepository } from "../repositories/public-articles.repository";

const listQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(
      "Trecho do título ou do resumo (sem diferenciar maiúsculas). Vazio ou só espaços é ignorado.",
    ),
  category: z
    .enum(ARTICLE_CATEGORIES)
    .optional()
    .describe("Só artigos desta categoria."),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .describe(
      "Página (1-based, 10 itens por página). Além da última, responde a última.",
    ),
});

// só campos públicos: o que não está aqui é descartado da resposta
export const publicArticleSchema = z.object({
  title: z.string().describe("Título do artigo."),
  slug: z.string().describe("Endereço do artigo na URL."),
  summary: z.string().describe("Resumo do artigo."),
  category: z.enum(ARTICLE_CATEGORIES).describe("Categoria do artigo."),
  publishedAt: z.date().describe("Data/hora da primeira publicação."),
  readingMinutes: z
    .number()
    .int()
    .describe("Tempo de leitura em minutos (200 palavras por minuto)."),
  author: z
    .object({
      name: z
        .string()
        .nullable()
        .describe("Nome do autor, ou null se não preencheu."),
      avatarUrl: z.string().nullable().describe("URL da foto, ou null."),
    })
    .describe("Autor do artigo."),
});

const listResponseSchema = z.object({
  items: z
    .array(publicArticleSchema)
    .describe(
      "Artigos da página, do publicado mais recentemente pro mais antigo.",
    ),
  total: z
    .number()
    .int()
    .describe("Total de artigos com a busca e a categoria aplicadas."),
  page: z.number().int().describe("Página devolvida."),
  pageSize: z.number().int().describe("Itens por página."),
  categories: z
    .array(
      z.object({
        category: z.enum(ARTICLE_CATEGORIES).describe("Categoria."),
        total: z.number().int().describe("Artigos publicados na categoria."),
      }),
    )
    .describe(
      "Todas as categorias, inclusive vazias. Não muda com a busca nem com o filtro.",
    ),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export type PublicArticlesRouteOptions = {
  publicArticlesRepository?: PublicArticlesRepository;
};

export const articlesListRoute: FastifyPluginAsyncZod<
  PublicArticlesRouteOptions
> = async (app, opts) => {
  let repository = opts.publicArticlesRepository;

  function getRepository(): PublicArticlesRepository {
    repository ??= createPublicArticlesRepository(createDb(getDatabaseUrl()));
    return repository;
  }

  app.get(
    "/articles",
    {
      schema: {
        tags: ["Blog"],
        summary: "Lista os artigos publicados",
        description:
          "Pública, sem login. Traz só publicados, sem o corpo, e o total por categoria.",
        querystring: listQuerySchema,
        response: {
          200: listResponseSchema.describe("Página de artigos."),
          400: errorResponseSchema.describe("Filtro ou página inválidos."),
        },
      },
    },
    async (request, reply) => {
      const result = await listPublicArticles(getRepository(), request.query);
      return reply.status(200).send(result);
    },
  );
};
