import { authenticatedFetch } from "./http-client";

// arquivo de configuração de uma biblioteca (Sprint 6): título (ex:
// drizzle.config.ts) + conteúdo guardado como digitado; a ordem é a da lista
export type LibrarySnippet = {
  id: string;
  title: string;
  content: string;
  position: number;
};

export type LibrarySnippetInput = { title: string; content: string };

// mesmos limites do PUT /libraries/:id/snippets
export const LIBRARY_SNIPPETS_MAX_COUNT = 10;
export const LIBRARY_SNIPPET_TITLE_MAX_LENGTH = 120;
export const LIBRARY_SNIPPET_CONTENT_MAX_LENGTH = 10_000;

export const librarySnippetsQueryKey = (libraryId: string) =>
  ["library-snippets", libraryId] as const;

export class GetLibrarySnippetsError extends Error {}
export class ReplaceLibrarySnippetsError extends Error {}

export async function getLibrarySnippets(
  libraryId: string,
): Promise<LibrarySnippet[]> {
  const response = await authenticatedFetch(`/libraries/${libraryId}/snippets`);

  const body = await response.json();

  if (!response.ok) {
    throw new GetLibrarySnippetsError(
      body.error ?? "Não foi possível buscar os arquivos de configuração",
    );
  }

  return body;
}

// substitui a lista inteira (lista vazia apaga todos)
export async function replaceLibrarySnippets(
  libraryId: string,
  snippets: LibrarySnippetInput[],
): Promise<LibrarySnippet[]> {
  const response = await authenticatedFetch(
    `/libraries/${libraryId}/snippets`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ snippets }),
    },
  );

  const body = await response.json();

  if (!response.ok) {
    throw new ReplaceLibrarySnippetsError(
      body.error ?? "Não foi possível salvar os arquivos de configuração",
    );
  }

  return body;
}
