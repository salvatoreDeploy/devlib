import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createDb, getDatabaseUrl } from "@devlib/db";
import {
  ProjectNotFoundError,
  refreshProjectLibraries,
  REFRESH_CONCURRENCY,
  type ProjectLibrariesRefreshRepository,
} from "../services/project-libraries-refresh.service";
import { createProjectsRepository } from "../repositories/projects.repository";
import { createLibrariesRepository } from "../repositories/libraries.repository";
import { createNpmProvider } from "../providers/npm.provider";
import type { PackageProvider } from "../providers/package-registry";
import { createPypiProvider } from "../providers/pypi.provider";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import type { AuthConfig } from "../config/env";

const projectParamsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) do projeto."),
});

const refreshReportSchema = z.object({
  summary: z
    .object({
      refreshed: z.number().describe("Libs verificadas com sucesso."),
      failed: z.number().describe("Libs que falharam."),
    })
    .describe("Contagem do resultado."),
  items: z
    .array(
      z.object({
        libraryId: z.string().describe("Identificador da biblioteca."),
        name: z.string().describe("Nome da biblioteca no catálogo."),
        packageName: z.string().describe("Pacote vinculado (npm ou PyPI)."),
        status: z
          .enum(["refreshed", "failed"])
          .describe("Resultado da verificação desta lib."),
        latestVersion: z
          .string()
          .nullable()
          .describe("Versão mais recente gravada; null quando falhou."),
        reason: z
          .enum(["notFound", "unavailable", "invalidName", "unlinked"])
          .nullable()
          .describe(
            "Motivo da falha: `notFound` (pacote não existe no registry), `unavailable` (npm ou PyPI fora/timeout — a partir da primeira, as libs do mesmo ecossistema ainda não iniciadas nem são consultadas), `invalidName` (nome inválido no registry), `unlinked` (desvinculada ou excluída durante a verificação). null quando deu certo.",
          ),
        error: z
          .string()
          .nullable()
          .describe("Mensagem legível da falha; null quando deu certo."),
      }),
    )
    .describe("Uma entrada por lib vinculada, ordenadas por nome."),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export function createProjectLibrariesRefreshRepository(
  db: ReturnType<typeof createDb>,
): ProjectLibrariesRefreshRepository {
  return {
    ...createProjectsRepository(db),
    ...createLibrariesRepository(db),
  };
}

export type ProjectsLibrariesRefreshRouteOptions = {
  projectLibrariesRefreshRepository?: ProjectLibrariesRefreshRepository;
  npmProvider?: PackageProvider;
  pypiProvider?: PackageProvider;
  authConfig?: AuthConfig;
};

export const projectsLibrariesRefreshRoute: FastifyPluginAsyncZod<
  ProjectsLibrariesRefreshRouteOptions
> = async (app, opts) => {
  let repository = opts.projectLibrariesRefreshRepository;
  const providers = {
    npm: opts.npmProvider ?? createNpmProvider(),
    pypi: opts.pypiProvider ?? createPypiProvider(),
  };

  function getRepository(): ProjectLibrariesRefreshRepository {
    repository ??= createProjectLibrariesRefreshRepository(
      createDb(getDatabaseUrl()),
    );
    return repository;
  }

  app.post(
    "/projects/:id/libraries/refresh",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Projects"],
        summary: "Verifica no npm e no PyPI as bibliotecas vinculadas do projeto",
        description: `Busca de novo no registry de cada uma (npm ou PyPI) os metadados (versão mais recente, depreciada etc.) de todas as bibliotecas do projeto vinculadas a um pacote, com no máximo ${REFRESH_CONCURRENCY} consultas ao mesmo tempo, e grava cada uma como a verificação individual (\`POST /libraries/:id/package/refresh\`). Responde 200 com o relatório por lib mesmo quando alguma falha; se um registry ficar indisponível, as libs dele ainda não iniciadas falham como \`unavailable\` sem nova consulta. 404 se o projeto não existir ou não pertencer ao usuário autenticado.`,
        security: [{ bearerAuth: [] }],
        params: projectParamsSchema,
        response: {
          200: refreshReportSchema.describe("Relatório da verificação."),
          404: errorResponseSchema.describe(
            "Projeto não encontrado ou de outro usuário.",
          ),
        },
      },
    },
    async (request, reply) => {
      try {
        const report = await refreshProjectLibraries(
          getRepository(),
          providers,
          { userId: request.user.id, projectId: request.params.id },
        );
        return reply.status(200).send(report);
      } catch (error) {
        if (error instanceof ProjectNotFoundError) {
          return reply.status(404).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
