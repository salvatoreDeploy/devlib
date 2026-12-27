import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { createDb, getDatabaseUrl } from "@devlib/db";
import {
  LibraryNotFoundError,
  LibraryPackageAlreadyLinkedError,
  LibraryPackageNotLinkedError,
  toLibraryResponse,
  type LibraryPackageRepository,
  refreshLibraryPackage,
} from "../services/library-package.service";
import { createNpmProvider } from "../providers/npm.provider";
import {
  InvalidPackageNameError,
  PackageNotFoundError,
  RegistryUnavailableError,
  type PackageProvider,
} from "../providers/package-registry";
import { createPypiProvider } from "../providers/pypi.provider";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import type { AuthConfig } from "../config/env";
import { libraryWithPackageResponseSchema } from "./libraries-get.route";
import { createLibraryPackageRepository } from "./libraries-package-link.route";

const libraryParamsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) da biblioteca."),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

// erros de domínio/provider → status HTTP (mesmo mapa nas rotas de pacote)
function replyPackageError(reply: FastifyReply, error: unknown) {
  if (error instanceof InvalidPackageNameError) {
    return reply.status(400).send({ error: error.message });
  }
  if (
    error instanceof LibraryNotFoundError ||
    error instanceof PackageNotFoundError
  ) {
    return reply.status(404).send({ error: error.message });
  }
  if (
    error instanceof LibraryPackageAlreadyLinkedError ||
    error instanceof LibraryPackageNotLinkedError
  ) {
    return reply.status(409).send({ error: error.message });
  }
  if (error instanceof RegistryUnavailableError) {
    return reply.status(502).send({ error: error.message });
  }
  throw error;
}

export type LibrariesPackageRefreshRouteOptions = {
  libraryPackageRepository?: LibraryPackageRepository;
  npmProvider?: PackageProvider;
  pypiProvider?: PackageProvider;
  authConfig?: AuthConfig;
};

export const librariesPackageRefreshRoute: FastifyPluginAsyncZod<
  LibrariesPackageRefreshRouteOptions
> = async (app, opts) => {
  let libraryPackageRepository = opts.libraryPackageRepository;
  const providers = {
    npm: opts.npmProvider ?? createNpmProvider(),
    pypi: opts.pypiProvider ?? createPypiProvider(),
  };

  function getRepository(): LibraryPackageRepository {
    libraryPackageRepository ??= createLibraryPackageRepository(
      createDb(getDatabaseUrl()),
    );
    return libraryPackageRepository;
  }

  app.post(
    "/libraries/:id/package/refresh",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Verifica de novo o pacote vinculado",
        description:
          "Busca de novo no registry (npm ou PyPI) os metadados do pacote vinculado (versão mais recente, depreciada etc.) e grava com a data da verificação. 404 se a biblioteca não existe ou o pacote sumiu do registry, 409 se a biblioteca não tem vínculo, 502 se o registry não responde.",
        security: [{ bearerAuth: [] }],
        params: libraryParamsSchema,
        response: {
          200: libraryWithPackageResponseSchema.describe(
            "Biblioteca com os metadados atualizados.",
          ),
          404: errorResponseSchema.describe(
            "Biblioteca ou pacote não encontrado.",
          ),
          409: errorResponseSchema.describe("Biblioteca sem vínculo."),
          502: errorResponseSchema.describe("npm ou PyPI indisponível."),
        },
      },
    },
    async (request, reply) => {
      try {
        const library = await refreshLibraryPackage(
          getRepository(),
          providers,
          request.params.id,
        );
        return reply.status(200).send(toLibraryResponse(library));
      } catch (error) {
        return replyPackageError(reply, error);
      }
    },
  );
};
