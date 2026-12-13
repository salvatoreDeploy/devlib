import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import {
  replaceLibrarySnippets,
  LibraryNotFoundError,
} from "../services/library-snippets.service";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import {
  createLibrarySnippetsRepositoryGetter,
  librarySnippetsErrorResponseSchema,
  librarySnippetsParamsSchema,
  librarySnippetsResponseSchema,
  type LibrariesSnippetsRouteOptions,
} from "./libraries-snippets-list.route";

export const LIBRARY_SNIPPETS_MAX_COUNT = 10;
export const LIBRARY_SNIPPET_TITLE_MAX_LENGTH = 120;
export const LIBRARY_SNIPPET_CONTENT_MAX_LENGTH = 10_000;

// conteúdo gravado exatamente como veio (sem trim — é código: indentação e
// quebras de linha importam); só vazio/só espaços e acima de 10.000
// caracteres são recusados
const snippetContentSchema = z
  .string()
  .max(LIBRARY_SNIPPET_CONTENT_MAX_LENGTH)
  .refine((value) => value.trim().length > 0, {
    message: "O conteúdo do snippet não pode ficar vazio.",
  });

const snippetBodySchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "O título do snippet é obrigatório.")
    .max(LIBRARY_SNIPPET_TITLE_MAX_LENGTH)
    .describe(
      "Nome do arquivo ou rótulo (ex: `drizzle.config.ts`), com espaços nas pontas removidos; até 120 caracteres.",
    ),
  content: snippetContentSchema.describe(
    "Código, gravado como veio. Até 10.000 caracteres, não pode ser só espaços.",
  ),
});

const replaceSnippetsBodySchema = z.object({
  snippets: z
    .array(snippetBodySchema)
    .max(LIBRARY_SNIPPETS_MAX_COUNT)
    // os títulos viram as abas do detalhe: repetidos ficariam ambíguos
    .superRefine((snippets, ctx) => {
      const seen = new Set<string>();
      snippets.forEach((snippet, index) => {
        const key = snippet.title.toLowerCase();
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, "title"],
            message: `Título repetido: "${snippet.title}".`,
          });
        }
        seen.add(key);
      });
    })
    .describe(
      "Lista completa de snippets, na ordem das abas (substitui a atual). Até 10; `[]` apaga todos; títulos únicos (sem diferenciar maiúsculas).",
    ),
});

export const librariesSnippetsReplaceRoute: FastifyPluginAsyncZod<
  LibrariesSnippetsRouteOptions
> = async (app, opts) => {
  const getRepository = createLibrarySnippetsRepositoryGetter(opts);

  app.put(
    "/libraries/:id/snippets",
    {
      preHandler: createAuthenticateMiddleware(opts.authConfig),
      schema: {
        tags: ["Libraries"],
        summary: "Substitui os snippets de configuração de uma biblioteca",
        description:
          "Regrava a lista inteira de snippets da biblioteca numa transação — a posição de cada um é a ordem enviada. Responde 400 em validação (incluindo títulos repetidos) e 404 se a biblioteca não existir.",
        security: [{ bearerAuth: [] }],
        params: librarySnippetsParamsSchema,
        body: replaceSnippetsBodySchema,
        response: {
          200: librarySnippetsResponseSchema.describe(
            "Snippets gravados, ordenados por posição.",
          ),
          404: librarySnippetsErrorResponseSchema.describe(
            "Biblioteca não encontrada.",
          ),
        },
      },
    },
    async (request, reply) => {
      try {
        const snippets = await replaceLibrarySnippets(
          getRepository(),
          request.params.id,
          request.body.snippets,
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
