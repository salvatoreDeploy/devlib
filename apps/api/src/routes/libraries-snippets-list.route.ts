import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createDb, getDatabaseUrl } from "@devlib/db";
import {
  listLibrarySnippets,
  LibraryNotFoundError,
  type LibrarySnippetsRepository,
} from "../services/library-snippets.service";
import { createLibrarySnippetsRepository } from "../repositories/library-snippets.repository";
import { createLibrariesRepository } from "../repositories/libraries.repository";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import type { AuthConfig } from "../config/env";

export const librarySnippetsParamsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) da biblioteca."),
});

const snippetResponseSchema = z.object({
  id: z.string().describe("Identificador (UUID) do snippet."),
  title: z
    .string()
    .describe(
      "Título do snippet — nome do arquivo ou rótulo (ex: `drizzle.config.ts`).",
    ),
  content: z
    .string()
    .describe("Código do snippet, exatamente como foi gravado."),
  position: z
    .number()
    .int()
    .describe("Posição do snippet na lista (0 = primeiro)."),
});

// mesma resposta no PUT /libraries/:id/snippets
export const librarySnippetsResponseSchema = z
  .array(snippetResponseSchema)
  .describe("Snippets da biblioteca, ordenados por posição.");

export const librarySnippetsErrorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export type LibrariesSnippetsRouteOptions = {
  librarySnippetsRepository?: LibrarySnippetsRepository;
  authConfig?: AuthConfig;
};

export function createLibrarySnippetsRepositoryGetter(
  opts: LibrariesSnippetsRouteOptions,
): () => LibrarySnippetsRepository {
  let repository = opts.librarySnippetsRepository;

  return () => {
    if (!repository) {
      const db = createDb(getDatabaseUrl());
      repository = {
        ...createLibrarySnippetsRepository(db),
        ...createLibrariesRepository(db),
      };
    }
    return repository;
  };
}

export const librariesSnippetsListRoute: FastifyPluginAsyncZod<
  LibrariesSnippetsRouteOptions
> = async (app, opts) => {
  const getRepository = createLibrarySnippetsRepositoryGetter(opts);

  app.get(
    "/libraries/:id/snippets",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Lista os snippets de configuração de uma biblioteca",
        description:
          "Retorna os snippets de configuração da biblioteca (um por arquivo), ordenados por posição. Responde 404 se a biblioteca não existir.",
        security: [{ bearerAuth: [] }],
        params: librarySnippetsParamsSchema,
        response: {
          200: librarySnippetsResponseSchema,
          404: librarySnippetsErrorResponseSchema.describe(
            "Biblioteca não encontrada.",
          ),
        },
      },
    },
    async (request, reply) => {
      try {
        const snippets = await listLibrarySnippets(
          getRepository(),
          request.params.id,
        );
        return reply.status(200).send(snippets);
      } catch (error) {
        if (error instanceof LibraryNotFoundError) {
          return reply.status(404).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
