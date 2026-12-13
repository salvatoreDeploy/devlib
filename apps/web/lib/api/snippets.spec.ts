import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getLibrarySnippets,
  GetLibrarySnippetsError,
  replaceLibrarySnippets,
  ReplaceLibrarySnippetsError,
} from "./snippets";
import { authenticatedFetch } from "./http-client";

vi.mock("./http-client", () => ({ authenticatedFetch: vi.fn() }));

const snippets = [
  {
    id: "snippet-1",
    title: "drizzle.config.ts",
    content: 'export default defineConfig({\n  dialect: "postgresql",\n});',
    position: 0,
  },
];

afterEach(() => {
  vi.mocked(authenticatedFetch).mockReset();
});

describe("getLibrarySnippets", () => {
  it("retorna os arquivos de configuração da biblioteca", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(snippets),
    } as Response);

    const result = await getLibrarySnippets("library-1");

    expect(result).toEqual(snippets);
    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/libraries/library-1/snippets",
    );
  });

  it("lança GetLibrarySnippetsError com a mensagem da API quando a busca falha", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      json: () => Promise.resolve({ error: "Biblioteca não encontrada" }),
    } as Response);

    const promise = getLibrarySnippets("library-x");

    await expect(promise).rejects.toThrow("Biblioteca não encontrada");
    await expect(promise).rejects.toBeInstanceOf(GetLibrarySnippetsError);
  });
});

describe("replaceLibrarySnippets", () => {
  it("envia PUT com a lista inteira e retorna a lista salva", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(snippets),
    } as Response);

    const input = [{ title: snippets[0].title, content: snippets[0].content }];
    const result = await replaceLibrarySnippets("library-1", input);

    expect(result).toEqual(snippets);
    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/libraries/library-1/snippets",
      expect.objectContaining({
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ snippets: input }),
      }),
    );
  });

  it("envia lista vazia pra apagar todos", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve([]),
    } as Response);

    await expect(replaceLibrarySnippets("library-1", [])).resolves.toEqual([]);
    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/libraries/library-1/snippets",
      expect.objectContaining({ body: JSON.stringify({ snippets: [] }) }),
    );
  });

  it("lança ReplaceLibrarySnippetsError com a mensagem da API quando falha", async () => {
    vi.mocked(authenticatedFetch).mockResolvedValue({
      ok: false,
      json: () =>
        Promise.resolve({ error: "Títulos de arquivo não podem se repetir" }),
    } as Response);

    const promise = replaceLibrarySnippets("library-1", []);

    await expect(promise).rejects.toThrow(
      "Títulos de arquivo não podem se repetir",
    );
    await expect(promise).rejects.toBeInstanceOf(ReplaceLibrarySnippetsError);
  });
});
