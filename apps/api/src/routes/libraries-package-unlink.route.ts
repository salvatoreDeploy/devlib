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
  unlinkLibraryPackage,
} from "../services/library-package.service";
import {
  InvalidPackageNameError,
  PackageNotFoundError,
  RegistryUnavailableError,
  type PackageProvider,
} from "../providers/package-registry";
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

export type LibrariesPackageUnlinkRouteOptions = {
  libraryPackageRepository?: LibraryPackageRepository;
  npmProvider?: PackageProvider;
  pypiProvider?: PackageProvider;
  authConfig?: AuthConfig;
};

export const librariesPackageUnlinkRoute: FastifyPluginAsyncZod<
  LibrariesPackageUnlinkRouteOptions
> = async (app, opts) => {
  let libraryPackageRepository = opts.libraryPackageRepository;

  function getRepository(): LibraryPackageRepository {
    libraryPackageRepository ??= createLibraryPackageRepository(
      createDb(getDatabaseUrl()),
    );
    return libraryPackageRepository;
  }

  app.delete(
    "/libraries/:id/package",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Desvincula a biblioteca do pacote",
        description:
          "Limpa o vínculo e todos os metadados do pacote (a biblioteca volta a ficar sem versão/status). Idempotente. 404 se a biblioteca não existe.",
        security: [{ bearerAuth: [] }],
        params: libraryParamsSchema,
        response: {
          200: libraryWithPackageResponseSchema.describe(
            "Biblioteca sem vínculo.",
          ),
          404: errorResponseSchema.describe("Biblioteca não encontrada."),
        },
      },
    },
    async (request, reply) => {
      try {
        const library = await unlinkLibraryPackage(
          getRepository(),
          request.params.id,
        );
        return reply.status(200).send(toLibraryResponse(library));
      } catch (error) {
        return replyPackageError(reply, error);
      }
    },
  );
};
