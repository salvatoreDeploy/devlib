import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createDb, getDatabaseUrl } from "@devlib/db";
import {
  getLibraryWithCompanionPackages,
  LibraryNotFoundError,
  type LibraryCompanionPackagesRepository,
} from "../services/library-companion-packages.service";
import { createLibrariesRepository } from "../repositories/libraries.repository";
import { createLibraryCompanionPackagesRepository } from "../repositories/library-companion-packages.repository";
import { toLibraryResponse } from "../services/library-package.service";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import type { AuthConfig } from "../config/env";

const libraryParamsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) da biblioteca."),
});

const packageResponseSchema = z
  .object({
    ecosystem: z.string().describe("Ecossistema do pacote (`npm` ou `pypi`)."),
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
        "Mensagem de deprecated do npm (no PyPI, projeto marcado como inativo), ou null se não está depreciado.",
      ),
    description: z.string().nullable().describe("Descrição do pacote."),
    license: z.string().nullable().describe("Licença (ex: `MIT`)."),
    homepageUrl: z.string().nullable().describe("Link da documentação."),
    repositoryUrl: z.string().nullable().describe("Link do repositório."),
    checkedAt: z
      .date()
      .nullable()
      .describe("Quando os metadados foram buscados no registry."),
    peerDependencies: z
      .array(
        z.object({
          packageName: z.string().describe("Nome do peer no npm."),
          versionRange: z
            .string()
            .describe("Faixa de versão como publicada (ex: `^18 || ^19`)."),
          optional: z
            .boolean()
            .describe("true quando o npm marca o peer como opcional."),
        }),
      )
      .nullable()
      .describe(
        "peerDependencies da versão mais recente na última verificação — sugestões de pacotes complementares (lista crua, sem tirar os que já são complementares). Sempre vazia no PyPI. null = nunca verificado.",
      ),
  })
  .nullable()
  .describe(
    "Pacote vinculado no registry com os metadados guardados, ou null sem vínculo.",
  );

const companionPackageResponseSchema = z.object({
  packageName: z
    .string()
    .describe("Nome do pacote no npm (ex: `pg`, `@types/pg`)."),
  dev: z
    .boolean()
    .describe("true → instalado como dependência de desenvolvimento (`npm i -D`)."),
});

// mesma lista no PUT /libraries/:id/companion-packages
export const companionPackagesResponseSchema = z
  .array(companionPackageResponseSchema)
  .describe(
    "Pacotes complementares instalados junto com o pacote vinculado, na ordem do comando de instalação. `[]` sem nenhum (sempre `[]` sem vínculo).",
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
  createdAt: z.date().describe("Data/hora de criação da biblioteca."),
  updatedAt: z
    .date()
    .describe("Data/hora da última atualização da biblioteca."),
  package: packageResponseSchema,
  companionPackages: companionPackagesResponseSchema,
});

// mesma resposta nas rotas de vínculo (PUT/refresh/DELETE /libraries/:id/package)
export { libraryResponseSchema as libraryWithPackageResponseSchema };

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export type LibrariesGetRouteOptions = {
  libraryCompanionPackagesRepository?: LibraryCompanionPackagesRepository;
  authConfig?: AuthConfig;
};

// mesmo ponto de montagem no PUT /libraries/:id/companion-packages
export function createLibraryCompanionPackagesRepositoryGetter(
  opts: LibrariesGetRouteOptions,
): () => LibraryCompanionPackagesRepository {
  let repository = opts.libraryCompanionPackagesRepository;

  return () => {
    if (!repository) {
      const db = createDb(getDatabaseUrl());
      repository = {
        ...createLibraryCompanionPackagesRepository(db),
        ...createLibrariesRepository(db),
      };
    }
    return repository;
  };
}

export const librariesGetRoute: FastifyPluginAsyncZod<
  LibrariesGetRouteOptions
> = async (app, opts) => {
  const getRepository = createLibraryCompanionPackagesRepositoryGetter(opts);

  app.get(
    "/libraries/:id",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Detalha uma biblioteca",
        description:
          "Retorna uma biblioteca do catálogo global pelo id, com o pacote vinculado e os pacotes complementares. Responde 404 se não existir.",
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
        const library = await getLibraryWithCompanionPackages(
          getRepository(),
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
