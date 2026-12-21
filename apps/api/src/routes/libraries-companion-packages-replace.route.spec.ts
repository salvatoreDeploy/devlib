import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { LibraryCompanionPackagesRepository } from "../services/library-companion-packages.service";
import type { AuthConfig } from "../config/env";

const fakeAuthConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

function authHeader(userId = "user-1") {
  const token = signAccessToken(
    { sub: userId, email: "ana@example.com" },
    fakeAuthConfig.jwtSecret,
    fakeAuthConfig.accessExpiresIn,
  );
  return `Bearer ${token}`;
}

const date = new Date("2026-12-17T00:00:00Z");

const unlinkedLibrary = {
  id: "library-1",
  name: "Drizzle ORM",
  categoryId: null,
  notes: null,
  createdAt: date,
  updatedAt: date,
  ecosystem: null,
  packageName: null,
  latestVersion: null,
  deprecated: null,
  packageDescription: null,
  license: null,
  homepageUrl: null,
  repositoryUrl: null,
  packageCheckedAt: null,
  peerDependencies: null,
};

const linkedLibrary = {
  ...unlinkedLibrary,
  ecosystem: "npm",
  packageName: "drizzle-orm",
};

type CompanionInput = { packageName: string; dev: boolean };

function savedRows(input: CompanionInput[]) {
  return input.map((companion, position) => ({
    id: `companion-${position}`,
    libraryId: "library-1",
    ...companion,
    position,
    createdAt: date,
  }));
}

function fakeRepository(
  overrides: Partial<LibraryCompanionPackagesRepository> = {},
): LibraryCompanionPackagesRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(linkedLibrary),
    listLibraryCompanionPackages: vi.fn().mockResolvedValue([]),
    replaceLibraryCompanionPackages: vi.fn(
      async (_libraryId: string, input: CompanionInput[]) => savedRows(input),
    ),
    ...overrides,
  };
}

function put(
  repository: LibraryCompanionPackagesRepository,
  payload: unknown,
  libraryId = "library-1",
) {
  const app = buildServer({
    libraryCompanionPackagesRepository: repository,
    authConfig: fakeAuthConfig,
  });
  return app.inject({
    method: "PUT",
    url: `/libraries/${libraryId}/companion-packages`,
    headers: { authorization: authHeader() },
    payload: payload as Record<string, unknown>,
  });
}

describe("PUT /libraries/:id/companion-packages", () => {
  it("retorna 200 com a lista gravada (packageName + dev, na ordem); nome com trim", async () => {
    const repository = fakeRepository();

    const response = await put(repository, {
      companionPackages: [
        { packageName: " pg ", dev: false },
        { packageName: "drizzle-kit", dev: true },
        { packageName: "@types/pg", dev: true },
      ],
    });

    expect(response.statusCode).toBe(200);
    expect(repository.replaceLibraryCompanionPackages).toHaveBeenCalledWith(
      "library-1",
      [
        { packageName: "pg", dev: false },
        { packageName: "drizzle-kit", dev: true },
        { packageName: "@types/pg", dev: true },
      ],
    );
    expect(response.json()).toEqual([
      { packageName: "pg", dev: false },
      { packageName: "drizzle-kit", dev: true },
      { packageName: "@types/pg", dev: true },
    ]);
  });

  it("dev omitido vale false", async () => {
    const repository = fakeRepository();

    const response = await put(repository, {
      companionPackages: [{ packageName: "pg" }],
    });

    expect(response.statusCode).toBe(200);
    expect(repository.replaceLibraryCompanionPackages).toHaveBeenCalledWith(
      "library-1",
      [{ packageName: "pg", dev: false }],
    );
  });

  it("lista vazia apaga todos (200 com [])", async () => {
    const repository = fakeRepository();

    const response = await put(repository, { companionPackages: [] });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual([]);
  });

  it("aceita exatamente 20 pacotes", async () => {
    const companionPackages = Array.from({ length: 20 }, (_, i) => ({
      packageName: `pacote-${i}`,
      dev: false,
    }));

    const response = await put(fakeRepository(), { companionPackages });

    expect(response.statusCode).toBe(200);
  });

  describe("validação (400, sem gravar)", () => {
    const cases: [string, unknown][] = [
      ["sem a chave companionPackages", {}],
      ["companionPackages não é lista", { companionPackages: "pg" }],
      [
        "mais de 20 pacotes",
        {
          companionPackages: Array.from({ length: 21 }, (_, i) => ({
            packageName: `pacote-${i}`,
          })),
        },
      ],
      ["nome vazio", { companionPackages: [{ packageName: "" }] }],
      ["nome só com espaços", { companionPackages: [{ packageName: "   " }] }],
      ["nome com maiúsculas", { companionPackages: [{ packageName: "Pg" }] }],
      [
        "nome com espaço no meio",
        { companionPackages: [{ packageName: "drizzle kit" }] },
      ],
      [
        "nome com mais de 214 caracteres",
        { companionPackages: [{ packageName: "a".repeat(215) }] },
      ],
      [
        "dev não booleano",
        { companionPackages: [{ packageName: "pg", dev: "sim" }] },
      ],
      [
        "nomes repetidos (mesmo com espaços nas pontas)",
        {
          companionPackages: [
            { packageName: "pg", dev: false },
            { packageName: " pg ", dev: true },
          ],
        },
      ],
    ];

    for (const [name, payload] of cases) {
      it(name, async () => {
        const repository = fakeRepository();

        const response = await put(repository, payload);

        expect(response.statusCode).toBe(400);
        expect(repository.replaceLibraryCompanionPackages).not.toHaveBeenCalled();
      });
    }
  });

  it("400 quando um complementar é o próprio pacote vinculado", async () => {
    const repository = fakeRepository();

    const response = await put(repository, {
      companionPackages: [{ packageName: "drizzle-orm", dev: false }],
    });

    expect(response.statusCode).toBe(400);
    expect(response.json().error).toMatch(/é o pacote vinculado/);
    expect(repository.replaceLibraryCompanionPackages).not.toHaveBeenCalled();
  });

  it("409 quando a biblioteca não está vinculada ao npm", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(unlinkedLibrary),
    });

    const response = await put(repository, {
      companionPackages: [{ packageName: "pg", dev: false }],
    });

    expect(response.statusCode).toBe(409);
    expect(response.json().error).toMatch(/não está vinculada/);
    expect(repository.replaceLibraryCompanionPackages).not.toHaveBeenCalled();
  });

  it("404 quando a biblioteca não existe", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });

    const response = await put(repository, { companionPackages: [] }, "x");

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Biblioteca não encontrada" });
  });

  it("401 sem token", async () => {
    const app = buildServer({
      libraryCompanionPackagesRepository: fakeRepository(),
      authConfig: fakeAuthConfig,
    });

    const response = await app.inject({
      method: "PUT",
      url: "/libraries/library-1/companion-packages",
      payload: { companionPackages: [] },
    });

    expect(response.statusCode).toBe(401);
  });
});
