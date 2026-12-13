import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createDb, getDatabaseUrl } from "@devlib/db";
import {
  getLibrary,
  LibraryNotFoundError,
  type LibrariesRepository,
} from "../services/libraries.service";
import { createLibrariesRepository } from "../repositories/libraries.repository";
import { createCategoriesRepository } from "../repositories/categories.repository";
import { toLibraryResponse } from "../services/library-package.service";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import type { AuthConfig } from "../config/env";

const libraryParamsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) da biblioteca."),
});

const packageResponseSchema = z
  .object({
    ecosystem: z.string().describe("Ecossistema do pacote (`npm`)."),
    name: z
      .string()
      .describe("Nome do pacote no registry (ex: `tailwindcss`)."),
    latestVersion: z
      .string()
      .nullable()
      .describe("Versão mais recente na última verificação."),
    deprecated: z
      .string()
      .nullable()
      .describe(
        "Mensagem de deprecated do npm, ou null se não está depreciado.",
      ),
    description: z.string().nullable().describe("Descrição do pacote."),
    license: z.string().nullable().describe("Licença (ex: `MIT`)."),
    homepageUrl: z.string().nullable().describe("Link da documentação."),
    repositoryUrl: z.string().nullable().describe("Link do repositório."),
    checkedAt: z
      .date()
      .nullable()
      .describe("Quando os metadados foram buscados no registry."),
  })
  .nullable()
  .describe(
    "Pacote vinculado no registry com os metadados guardados, ou null sem vínculo.",
  );

const libraryResponseSchema = z.object({
  id: z.string().describe("Identificador (UUID) da biblioteca."),
  name: z.string().describe("Nome da biblioteca."),
  categoryId: z
    .string()
    .nullable()
    .describe(
      "Identificador (UUID) da categoria, ou null quando não informada.",
    ),
  notes: z
    .string()
    .nullable()
    .describe("Notas livres, ou null quando não informadas."),
  configSnippet: z
    .string()
    .nullable()
    .describe("Snippet de configuração básica, ou null quando não informado."),
  createdAt: z.date().describe("Data/hora de criação da biblioteca."),
  updatedAt: z
    .date()
    .describe("Data/hora da última atualização da biblioteca."),
  package: packageResponseSchema,
});

// mesma resposta nas rotas de vínculo (PUT/refresh/DELETE /libraries/:id/package)
export { libraryResponseSchema as libraryWithPackageResponseSchema };

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export type LibrariesGetRouteOptions = {
  librariesRepository?: LibrariesRepository;
  authConfig?: AuthConfig;
};

export const librariesGetRoute: FastifyPluginAsyncZod<
  LibrariesGetRouteOptions
> = async (app, opts) => {
  let librariesRepository = opts.librariesRepository;

  function getLibrariesRepository(): LibrariesRepository {
    if (!librariesRepository) {
      const db = createDb(getDatabaseUrl());
      librariesRepository = {
        ...createLibrariesRepository(db),
        ...createCategoriesRepository(db),
      };
    }
    return librariesRepository;
  }

  app.get(
    "/libraries/:id",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Detalha uma biblioteca",
        description:
          "Retorna uma biblioteca do catálogo global pelo id. Responde 404 se não existir.",
        security: [{ bearerAuth: [] }],
        params: libraryParamsSchema,
        response: {
          200: libraryResponseSchema.describe("Biblioteca encontrada."),
          404: errorResponseSchema.describe("Biblioteca não encontrada."),
        },
      },
    },
    async (request, reply) => {
      try {
        const library = await getLibrary(
          getLibrariesRepository(),
          request.params.id,
        );
        return reply.status(200).send(toLibraryResponse(library));
      } catch (error) {
        if (error instanceof LibraryNotFoundError) {
          return reply.status(404).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
