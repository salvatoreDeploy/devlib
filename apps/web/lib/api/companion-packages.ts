import { authenticatedFetch } from "./http-client";
import type { LibraryCompanionPackage } from "./libraries";

// pacotes instalados junto com o pacote vinculado (Sprint 6); a lista é
// sempre gravada inteira, na ordem do comando de instalação

// mesmo limite do PUT /libraries/:id/companion-packages
export const LIBRARY_COMPANION_PACKAGES_MAX_COUNT = 20;

export class ReplaceLibraryCompanionPackagesError extends Error {}

// substitui a lista inteira (lista vazia apaga todos); 409 sem vínculo npm
export async function replaceLibraryCompanionPackages(
  libraryId: string,
  companionPackages: LibraryCompanionPackage[],
): Promise<LibraryCompanionPackage[]> {
  const response = await authenticatedFetch(
    `/libraries/${libraryId}/companion-packages`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ companionPackages }),
    },
  );

  const body = await response.json();

  if (!response.ok) {
    throw new ReplaceLibraryCompanionPackagesError(
      body.error ?? "Não foi possível salvar os pacotes complementares",
    );
  }

  return body;
}
