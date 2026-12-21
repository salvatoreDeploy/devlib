import { afterEach, describe, expect, it, vi } from "vitest";
import {
  replaceLibraryCompanionPackages,
  ReplaceLibraryCompanionPackagesError,
} from "./companion-packages";
import { authenticatedFetch } from "./http-client";

vi.mock("./http-client", () => ({ authenticatedFetch: vi.fn() }));

const companions = [
  { packageName: "pg", dev: false },
  { packageName: "drizzle-kit", dev: true },
];

afterEach(() => {
  vi.mocked(authenticatedFetch).mockReset();
});

describe("replaceLibraryCompanionPackages", () => {
  it("envia PUT com a lista inteira e retorna a lista salva", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(companions),
    } as Response);

    const result = await replaceLibraryCompanionPackages(
      "library-1",
      companions,
    );

    expect(result).toEqual(companions);
    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/libraries/library-1/companion-packages",
      expect.objectContaining({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companionPackages: companions }),
      }),
    );
  });

  it("envia lista vazia pra apagar todos", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    } as Response);

    await expect(
      replaceLibraryCompanionPackages("library-1", []),
    ).resolves.toEqual([]);
    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/libraries/library-1/companion-packages",
      expect.objectContaining({
        body: JSON.stringify({ companionPackages: [] }),
      }),
    );
  });

  it("lança ReplaceLibraryCompanionPackagesError com a mensagem da API quando falha", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      json: () =>
        Promise.resolve({
          error:
            "A biblioteca não está vinculada a um pacote npm — vincule antes de adicionar pacotes complementares",
        }),
    } as Response);

    const promise = replaceLibraryCompanionPackages("library-1", companions);

    await expect(promise).rejects.toThrow(/não está vinculada/);
    await expect(promise).rejects.toBeInstanceOf(
      ReplaceLibraryCompanionPackagesError,
    );
  });
});
