import { afterEach, describe, expect, it, vi } from "vitest";
import { searchNpmPackages, SearchNpmPackagesError } from "./packages";
import { authenticatedFetch } from "./http-client";

vi.mock("./http-client", () => ({ authenticatedFetch: vi.fn() }));

const items = [
  {
    name: "drizzle-orm",
    version: "0.44.2",
    description: "Drizzle ORM is a lightweight TypeScript ORM",
  },
  { name: "drizzle-seed", version: "0.3.1", description: null },
];

describe("searchNpmPackages", () => {
  afterEach(() => {
    vi.mocked(authenticatedFetch).mockReset();
  });

  it("faz GET /packages/npm/search com o termo e devolve a lista de pacotes", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ items }),
    } as Response);

    const result = await searchNpmPackages("drizzle");

    expect(result).toEqual(items);
    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/packages/npm/search?q=drizzle",
    );
  });

  it("codifica o termo na query string", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ items: [] }),
    } as Response);

    await searchNpmPackages("@types/node & co");

    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/packages/npm/search?q=%40types%2Fnode+%26+co",
    );
  });

  it("lança SearchNpmPackagesError com a mensagem da API quando falha", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      json: () =>
        Promise.resolve({
          error: "Não foi possível consultar o npm agora. Tente de novo.",
        }),
    } as Response);

    const promise = searchNpmPackages("drizzle");

    await expect(promise).rejects.toBeInstanceOf(SearchNpmPackagesError);
    await expect(promise).rejects.toThrow(
      "Não foi possível consultar o npm agora. Tente de novo.",
    );
  });

  it("usa uma mensagem padrão quando a API não manda error", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({}),
    } as Response);

    await expect(searchNpmPackages("drizzle")).rejects.toThrow(
      "Não foi possível buscar no npm",
    );
  });
});
