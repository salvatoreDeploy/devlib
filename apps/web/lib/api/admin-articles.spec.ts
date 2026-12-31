import { beforeEach, describe, expect, it, vi } from "vitest";
import { getAdminArticles, GetAdminArticlesError } from "./admin-articles";
import { authenticatedFetch } from "./http-client";

vi.mock("./http-client", () => ({ authenticatedFetch: vi.fn() }));

const page = { items: [], total: 0, page: 1, pageSize: 10 };

function mockResponse(ok: boolean, body: unknown) {
  vi.mocked(authenticatedFetch).mockResolvedValue({
    ok,
    json: () => Promise.resolve(body),
  } as Response);
}

describe("getAdminArticles", () => {
  beforeEach(() => {
    vi.mocked(authenticatedFetch).mockReset();
  });

  it("devolve a página de artigos", async () => {
    mockResponse(true, page);

    expect(await getAdminArticles({})).toEqual(page);
    expect(authenticatedFetch).toHaveBeenCalledWith("/admin/articles");
  });

  it("manda busca, status e página na query, com a busca codificada", async () => {
    mockResponse(true, page);

    await getAdminArticles({ q: "c# & go", status: "draft", page: 2 });

    expect(authenticatedFetch).toHaveBeenCalledWith(
      "/admin/articles?q=c%23+%26+go&status=draft&page=2",
    );
  });

  it("lança GetAdminArticlesError com a mensagem da API", async () => {
    mockResponse(false, { error: "Acesso negado" });

    const promise = getAdminArticles({});
    await expect(promise).rejects.toBeInstanceOf(GetAdminArticlesError);
    await expect(promise).rejects.toThrow("Acesso negado");
  });

  it("usa uma mensagem padrão quando a API não manda uma", async () => {
    mockResponse(false, {});

    await expect(getAdminArticles({})).rejects.toThrow(
      "Não foi possível buscar os artigos",
    );
  });
});
