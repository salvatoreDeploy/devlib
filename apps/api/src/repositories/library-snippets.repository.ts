import { asc, eq } from "drizzle-orm";
import { librarySnippets, type createDb } from "@devlib/db";

export type DbClient = ReturnType<typeof createDb>;

export type LibrarySnippetRecord = {
  id: string;
  libraryId: string;
  title: string;
  content: string;
  position: number;
  createdAt: Date;
};

export type NewLibrarySnippet = { title: string; content: string };

export type LibrarySnippetsRepository = {
  listLibrarySnippets(libraryId: string): Promise<LibrarySnippetRecord[]>;
  replaceLibrarySnippets(
    libraryId: string,
    snippets: NewLibrarySnippet[],
  ): Promise<LibrarySnippetRecord[]>;
};

function byPosition(a: LibrarySnippetRecord, b: LibrarySnippetRecord) {
  return a.position - b.position;
}

export function createLibrarySnippetsRepository(
  db: DbClient,
): LibrarySnippetsRepository {
  return {
    async listLibrarySnippets(libraryId) {
      return db
        .select()
        .from(librarySnippets)
        .where(eq(librarySnippets.libraryId, libraryId))
        .orderBy(asc(librarySnippets.position));
    },

    // a lista é sempre regravada inteira: apagar + inserir na mesma
    // transação evita ficar sem snippets (ou com metade) se o insert falhar,
    // e dispensa reordenar posições uma a uma contra o unique
    // (library_id, position)
    async replaceLibrarySnippets(libraryId, snippets) {
      return db.transaction(async (tx) => {
        await tx
          .delete(librarySnippets)
          .where(eq(librarySnippets.libraryId, libraryId));

        if (snippets.length === 0) {
          return [];
        }

        const inserted = await tx
          .insert(librarySnippets)
          .values(
            snippets.map((snippet, position) => ({
              libraryId,
              title: snippet.title,
              content: snippet.content,
              position,
            })),
          )
          .returning();

        return inserted.sort(byPosition);
      });
    },
  };
}
