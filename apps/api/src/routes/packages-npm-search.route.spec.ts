import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import {
  NpmRegistryUnavailableError,
  type NpmSearchResult,
} from "../providers/npm.provider";
import type { AuthConfig } from "../config/env";

const fakeAuthConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

function authHeader() {
  const token = signAccessToken(
    { sub: "user-1", email: "ana@example.com" },
    fakeAuthConfig.jwtSecret,
    fakeAuthConfig.accessExpiresIn,
  );
  return `Bearer ${token}`;
}

const results: NpmSearchResult[] = [
  {
    name: "react",
    version: "19.0.0",
    description: "React is a JavaScript library.",
  },
  { name: "react-dom", version: "19.0.0", description: null },
];

function search(
  query: string,
  {
    searchPackages = vi.fn().mockResolvedValue(results),
    headers = { authorization: authHeader() },
  }: {
    searchPackages?: ReturnType<typeof vi.fn>;
    headers?: Record<string, string>;
  } = {},
) {
  const app = buildServer({
    npmSearchProvider: { searchPackages },
    authConfig: fakeAuthConfig,
  });
  return app.inject({
    method: "GET",
    url: `/packages/npm/search${query}`,
    headers,
  });
}

describe("GET /packages/npm/search", () => {
  it("responde 200 com os resultados do provider em { items }", async () => {
    const searchPackages = vi.fn().mockResolvedValue(results);

    const response = await search("?q=react", { searchPackages });

    expect(response.statusCode).toBe(200);
    expect(searchPackages).toHaveBeenCalledWith("react");
    expect(response.json()).toEqual({ items: results });
  });

  it("apara espaços do termo antes de buscar", async () => {
    const searchPackages = vi.fn().mockResolvedValue([]);

    const response = await search("?q=%20%20react%20", { searchPackages });

    expect(response.statusCode).toBe(200);
    expect(searchPackages).toHaveBeenCalledWith("react");
  });

  it("sem resultados responde 200 com lista vazia", async () => {
    const response = await search("?q=zzz", {
      searchPackages: vi.fn().mockResolvedValue([]),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ items: [] });
  });

  it.each([
    ["sem q", ""],
    ["q vazio", "?q="],
    ["q só com espaços", "?q=%20%20"],
    ["q acima de 214 caracteres", `?q=${"a".repeat(215)}`],
  ])("400 com %s, sem consultar o npm", async (_case, query) => {
    const searchPackages = vi.fn();

    const response = await search(query, { searchPackages });

    expect(response.statusCode).toBe(400);
    expect(searchPackages).not.toHaveBeenCalled();
  });

  it("502 quando o npm não responde", async () => {
    const response = await search("?q=react", {
      searchPackages: vi
        .fn()
        .mockRejectedValue(new NpmRegistryUnavailableError()),
    });

    expect(response.statusCode).toBe(502);
    expect(response.json().error).toMatch(/Não foi possível consultar o npm/);
  });

  it("401 sem token, sem consultar o npm", async () => {
    const searchPackages = vi.fn();

    const response = await search("?q=react", { searchPackages, headers: {} });

    expect(response.statusCode).toBe(401);
    expect(searchPackages).not.toHaveBeenCalled();
  });
});
