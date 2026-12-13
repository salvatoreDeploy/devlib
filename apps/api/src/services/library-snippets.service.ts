import type {
  LibrarySnippetRecord,
  LibrarySnippetsRepository as LibrarySnippetsDataRepository,
  NewLibrarySnippet,
} from "../repositories/library-snippets.repository";
import type { LibraryRecord } from "../repositories/libraries.repository";
import { LibraryNotFoundError } from "./libraries.service";

export type { LibrarySnippetRecord, NewLibrarySnippet };
export { LibraryNotFoundError };

export type LibrarySnippetsRepository = LibrarySnippetsDataRepository & {
  findLibraryById(id: string): Promise<LibraryRecord | undefined>;
};

async function assertLibraryExists(
  repository: LibrarySnippetsRepository,
  libraryId: string,
): Promise<void> {
  const library = await repository.findLibraryById(libraryId);

  if (!library) {
    throw new LibraryNotFoundError();
  }
}

export async function listLibrarySnippets(
  repository: LibrarySnippetsRepository,
  libraryId: string,
): Promise<LibrarySnippetRecord[]> {
  await assertLibraryExists(repository, libraryId);
  return repository.listLibrarySnippets(libraryId);
}

// a ordem da lista recebida vira a posição de cada snippet (ordem das abas)
export async function replaceLibrarySnippets(
  repository: LibrarySnippetsRepository,
  libraryId: string,
  snippets: NewLibrarySnippet[],
): Promise<LibrarySnippetRecord[]> {
  await assertLibraryExists(repository, libraryId);
  return repository.replaceLibrarySnippets(libraryId, snippets);
}
