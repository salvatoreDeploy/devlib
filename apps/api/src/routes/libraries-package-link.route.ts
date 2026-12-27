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
  linkLibraryPackage,
} from "../services/library-package.service";
import { createLibrariesRepository } from "../repositories/libraries.repository";
import { createLibraryCompanionPackagesRepository } from "../repositories/library-companion-packages.repository";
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

export type LibrariesPackageLinkRouteOptions = {
  libraryPackageRepository?: LibraryPackageRepository;
  npmProvider?: PackageProvider;
  pypiProvider?: PackageProvider;
  authConfig?: AuthConfig;
};

// as rotas de pacote leem os complementares pra devolver o mesmo schema do
// detalhe, e desvincular os apaga (mesmo ponto de montagem nas três)
export function createLibraryPackageRepository(
  db: ReturnType<typeof createDb>,
): LibraryPackageRepository {
  return {
    ...createLibrariesRepository(db),
    ...createLibraryCompanionPackagesRepository(db),
  };
}

const linkBodySchema = z.object({
  ecosystem: z
    .enum(["npm", "pypi"])
    .describe("Ecossistema do pacote: `npm` ou `pypi`."),
  packageName: z
    .string()
    .trim()
    .min(1)
    .max(214)
    .describe("Nome do pacote no registry (ex: `tailwindcss`, `@types/node`; no PyPI, `django`). No PyPI grafias equivalentes (`Flask_SQLAlchemy`) são gravadas na forma normalizada (`flask-sqlalchemy`)."),
});

export const librariesPackageLinkRoute: FastifyPluginAsyncZod<
  LibrariesPackageLinkRouteOptions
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

  app.put(
    "/libraries/:id/package",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Vincula a biblioteca a um pacote npm ou PyPI",
        description:
          "Consulta o pacote no registry do ecossistema e grava o vínculo e os metadados (versão mais recente, depreciada, descrição, licença, links) na biblioteca. Vincular de novo ao mesmo pacote atualiza os dados; a outro pacote troca o vínculo (trocar de ecossistema apaga os pacotes complementares, que são do npm). Biblioteca é catálogo global: qualquer usuário autenticado pode vincular. 400 se o nome não é válido no registry, 404 se a biblioteca ou o pacote não existe, 409 se o pacote já está vinculado a outra biblioteca, 502 se o registry não responde.",
        security: [{ bearerAuth: [] }],
        params: libraryParamsSchema,
        body: linkBodySchema,
        response: {
          200: libraryWithPackageResponseSchema.describe(
            "Biblioteca vinculada.",
          ),
          400: errorResponseSchema.describe("Nome de pacote inválido."),
          404: errorResponseSchema.describe(
            "Biblioteca ou pacote não encontrado.",
          ),
          409: errorResponseSchema.describe(
            "Pacote já vinculado a outra biblioteca.",
          ),
          502: errorResponseSchema.describe("npm ou PyPI indisponível."),
        },
      },
    },
    async (request, reply) => {
      try {
        const library = await linkLibraryPackage(getRepository(), providers, {
          libraryId: request.params.id,
          ecosystem: request.body.ecosystem,
          packageName: request.body.packageName,
        });
        return reply.status(200).send(toLibraryResponse(library));
      } catch (error) {
        return replyPackageError(reply, error);
      }
    },
  );
};
