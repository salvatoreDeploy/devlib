import { authenticatedFetch } from "./http-client";

// pacote devolvido pela busca no npm (GET /packages/npm/search)
export type NpmPackageSearchResult = {
  name: string;
  // versão mais recente publicada
  version: string;
  description: string | null;
};

export class SearchNpmPackagesError extends Error {}

export async function searchNpmPackages(
  q: string,
): Promise<NpmPackageSearchResult[]> {
  const params = new URLSearchParams({ q });
  const response = await authenticatedFetch(`/packages/npm/search?${params}`);

  const body = await response.json();

  if (!response.ok) {
    throw new SearchNpmPackagesError(
      body.error ?? "Não foi possível buscar no npm",
    );
  }

  return body.items;
}
