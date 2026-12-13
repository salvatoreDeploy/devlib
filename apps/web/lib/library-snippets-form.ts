import { z } from "zod";
import {
  LIBRARY_SNIPPET_CONTENT_MAX_LENGTH,
  LIBRARY_SNIPPET_TITLE_MAX_LENGTH,
  LIBRARY_SNIPPETS_MAX_COUNT,
  type LibrarySnippet,
  type LibrarySnippetInput,
} from "./api/snippets";

// Lista de arquivos de configuração nos formulários de biblioteca (criação e
// modo edição) — mesmas regras do PUT /libraries/:id/snippets

const snippetSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Dê um nome ao arquivo")
    .max(
      LIBRARY_SNIPPET_TITLE_MAX_LENGTH,
      "O nome do arquivo deve ter no máximo 120 caracteres",
    ),
  // sem trim: é código, indentação e quebras de linha importam
  content: z
    .string()
    .max(
      LIBRARY_SNIPPET_CONTENT_MAX_LENGTH,
      "O conteúdo do arquivo deve ter no máximo 10.000 caracteres",
    )
    .refine(
      (content) => content.trim().length > 0,
      "O conteúdo do arquivo não pode ficar vazio",
    ),
});

export const librarySnippetsSchema = z
  .array(snippetSchema)
  .max(LIBRARY_SNIPPETS_MAX_COUNT, "No máximo 10 arquivos")
  .superRefine((snippets, ctx) => {
    const seen = new Set<string>();
    snippets.forEach((snippet, index) => {
      const key = snippet.title.trim().toLowerCase();
      if (!key) return;
      if (seen.has(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [index, "title"],
          message: "Já existe um arquivo com esse nome",
        });
      }
      seen.add(key);
    });
  });

// forma que o form pai precisa ter pra usar <LibrarySnippetsFields />
export type LibrarySnippetsFormValues = { snippets: LibrarySnippetInput[] };

// a lista do form difere da salva? (só então vale o PUT)
export function snippetsChanged(
  saved: LibrarySnippet[],
  current: LibrarySnippetInput[],
) {
  return (
    saved.length !== current.length ||
    saved.some(
      (snippet, index) =>
        snippet.title !== current[index].title ||
        snippet.content !== current[index].content,
    )
  );
}
