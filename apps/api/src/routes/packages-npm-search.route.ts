import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  createNpmProvider,
  NPM_SEARCH_SIZE,
  NpmRegistryUnavailableError,
  type NpmSearchResult,
} from "../providers/npm.provider";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import type { AuthConfig } from "../config/env";

// Busca de pacotes no npm pro autopreenchimento do cadastro de biblioteca.
// Sem regra de negócio nem banco: a rota fala direto com o provider (que é
// quem isola a chamada externa — CLAUDE.md).

export type NpmSearchProvider = {
  searchPackages(query: string): Promise<NpmSearchResult[]>;
};

export type PackagesNpmSearchRouteOptions = {
  // nome próprio (não `npmProvider`): as opções de todas as rotas se juntam
  // em BuildServerDeps, e os fakes de getPackage não precisam ganhar search
  npmSearchProvider?: NpmSearchProvider;
  authConfig?: AuthConfig;
};

const searchQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .min(1)
    .max(214)
    .describe("Termo de busca (nome ou palavra-chave do pacote)."),
});

const searchResultSchema = z.object({
  name: z.string().describe("Nome do pacote no npm."),
  version: z.string().describe("Versão mais recente publicada."),
  description: z
    .string()
    .nullable()
    .describe("Descrição do pacote; null quando o npm não traz."),
});

const searchResponseSchema = z.object({
  items: z
    .array(searchResultSchema)
    .max(NPM_SEARCH_SIZE)
    .describe(`Até ${NPM_SEARCH_SIZE} pacotes, na ordem de relevância do npm.`),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export const packagesNpmSearchRoute: FastifyPluginAsyncZod<
  PackagesNpmSearchRouteOptions
> = async (app, opts) => {
  const npmSearchProvider = opts.npmSearchProvider ?? createNpmProvider();

  app.get(
    "/packages/npm/search",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Packages"],
        summary: "Busca pacotes no npm",
        description: `Consulta a busca do registry do npm (\`/-/v1/search\`) e devolve até ${NPM_SEARCH_SIZE} pacotes (nome, versão mais recente, descrição). Usada pelo autopreenchimento do cadastro de biblioteca; não grava nada. 400 com termo vazio ou acima de 214 caracteres, 502 se o npm não responde.`,
        security: [{ bearerAuth: [] }],
        querystring: searchQuerySchema,
        response: {
          200: searchResponseSchema.describe("Pacotes encontrados."),
          400: errorResponseSchema.describe("Termo de busca inválido."),
          502: errorResponseSchema.describe("npm indisponível."),
        },
      },
    },
    async (request, reply) => {
      try {
        const items = await npmSearchProvider.searchPackages(request.query.q);
        return reply.status(200).send({ items });
      } catch (error) {
        if (error instanceof NpmRegistryUnavailableError) {
          return reply.status(502).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
