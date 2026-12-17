import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import {
  replaceLibraryCompanionPackages,
  CompanionPackageIsLinkedPackageError,
  LibraryNotFoundError,
  LibraryNotLinkedToNpmError,
} from "../services/library-companion-packages.service";
import { isValidNpmPackageName } from "../providers/npm.provider";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import {
  companionPackagesResponseSchema,
  createLibraryCompanionPackagesRepositoryGetter,
  type LibrariesGetRouteOptions,
} from "./libraries-get.route";

export const LIBRARY_COMPANION_PACKAGES_MAX_COUNT = 20;

const paramsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) da biblioteca."),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

const companionPackageBodySchema = z.object({
  // só a regra de nome do npm (função pura do provider) — o pacote não é
  // consultado no registry ao salvar
  packageName: z
    .string()
    .trim()
    .refine(isValidNpmPackageName, {
      message: "Nome de pacote npm inválido.",
    })
    .describe(
      "Nome do pacote no npm (ex: `pg`, `@types/pg`), com espaços nas pontas removidos. Precisa ser um nome npm válido.",
    ),
  dev: z
    .boolean()
    .default(false)
    .describe(
      "true → dependência de desenvolvimento (`npm i -D`). Omitido vale false.",
    ),
});

const replaceBodySchema = z.object({
  companionPackages: z
    .array(companionPackageBodySchema)
    .max(LIBRARY_COMPANION_PACKAGES_MAX_COUNT)
    .superRefine((companionPackages, ctx) => {
      const seen = new Set<string>();
      companionPackages.forEach((companion, index) => {
        if (seen.has(companion.packageName)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, "packageName"],
            message: `Pacote repetido: "${companion.packageName}".`,
          });
        }
        seen.add(companion.packageName);
      });
    })
    .describe(
      "Lista completa de pacotes complementares, na ordem do comando de instalação (substitui a atual). Até 20; `[]` apaga todos; sem repetir nomes nem o pacote vinculado.",
    ),
});

function replyError(reply: FastifyReply, error: unknown) {
  if (error instanceof CompanionPackageIsLinkedPackageError) {
    return reply.status(400).send({ error: error.message });
  }
  if (error instanceof LibraryNotFoundError) {
    return reply.status(404).send({ error: error.message });
  }
  if (error instanceof LibraryNotLinkedToNpmError) {
    return reply.status(409).send({ error: error.message });
  }
  throw error;
}

export const librariesCompanionPackagesReplaceRoute: FastifyPluginAsyncZod<
  LibrariesGetRouteOptions
> = async (app, opts) => {
  const getRepository = createLibraryCompanionPackagesRepositoryGetter(opts);

  app.put(
    "/libraries/:id/companion-packages",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Substitui os pacotes complementares de uma biblioteca",
        description:
          "Regrava numa transação a lista de pacotes instalados junto com o pacote vinculado (ex: `pg` e `drizzle-kit` pro `drizzle-orm`); a posição de cada um é a ordem enviada. Só com vínculo npm (409 sem vínculo). Responde 400 em validação (nome inválido, repetido ou igual ao pacote vinculado) e 404 se a biblioteca não existir.",
        security: [{ bearerAuth: [] }],
        params: paramsSchema,
        body: replaceBodySchema,
        response: {
          200: companionPackagesResponseSchema.describe(
            "Pacotes complementares gravados, na ordem.",
          ),
          400: errorResponseSchema.describe(
            "Um dos pacotes é o próprio pacote vinculado.",
          ),
          404: errorResponseSchema.describe("Biblioteca não encontrada."),
          409: errorResponseSchema.describe(
            "Biblioteca sem vínculo com o npm.",
          ),
        },
      },
    },
    async (request, reply) => {
      try {
        const saved = await replaceLibraryCompanionPackages(
          getRepository(),
          request.params.id,
          request.body.companionPackages,
        );
        return reply
          .status(200)
          .send(saved.map(({ packageName, dev }) => ({ packageName, dev })));
      } catch (error) {
        return replyError(reply, error);
      }
    },
  );
};
