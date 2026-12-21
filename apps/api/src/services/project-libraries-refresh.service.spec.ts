import { describe, it, expect, vi } from "vitest";
import {
  refreshProjectLibraries,
  ProjectNotFoundError,
  REFRESH_CONCURRENCY,
  type ProjectLibrariesRefreshRepository,
} from "./project-libraries-refresh.service";
import {
  InvalidNpmPackageNameError,
  NpmPackageNotFoundError,
  NpmRegistryUnavailableError,
  type NpmPackageInfo,
} from "../providers/npm.provider";

const date = new Date("2026-12-06T00:00:00Z");

const project = {
  id: "project-1",
  userId: "user-1",
  name: "DevLib",
  description: null,
  createdAt: date,
  updatedAt: date,
};

function linkedRow(name: string, packageName = name) {
  return { id: `library-${name}`, name, ecosystem: "npm", packageName };
}

function detail(name: string, packageName = name) {
  return {
    id: `library-${name}`,
    name,
    categoryId: null,
    notes: null,
    createdAt: date,
    updatedAt: date,
    ecosystem: "npm",
    packageName,
    latestVersion: null,
    deprecated: null,
    packageDescription: null,
    license: null,
    homepageUrl: null,
    repositoryUrl: null,
    packageCheckedAt: null,
    peerDependencies: null,
  };
}

function info(name: string, latestVersion = "1.0.0"): NpmPackageInfo {
  return {
    name,
    latestVersion,
    deprecated: null,
    description: null,
    license: null,
    homepageUrl: null,
    repositoryUrl: null,
    peerDependencies: [],
  };
}

const rows = [
  linkedRow("react"),
  linkedRow("tailwind css", "tailwindcss"),
  linkedRow("zod"),
];

function fakeRepository(
  overrides: Partial<ProjectLibrariesRefreshRepository> = {},
  linked = rows,
) {
  const byId = new Map(
    linked.map((row) => [row.id, detail(row.name, row.packageName)]),
  );
  const repository: ProjectLibrariesRefreshRepository = {
    findProjectById: vi.fn().mockResolvedValue(project),
    findLinkedLibrariesByProjectId: vi.fn().mockResolvedValue(linked),
    findLibraryById: vi.fn(async (id: string) => byId.get(id)),
    findLibraryByPackage: vi.fn(),
    updateLibraryPackage: vi.fn(async (id: string, data) => ({
      ...(byId.get(id) as ReturnType<typeof detail>),
      ...data,
    })),
    ...overrides,
  };
  return repository;
}

function fakeProvider(
  impl: (name: string) => Promise<NpmPackageInfo> = async (name) =>
    info(name, "2.0.0"),
) {
  return { getPackage: vi.fn(impl) };
}

const input = { userId: "user-1", projectId: "project-1" };

describe("refreshProjectLibraries", () => {
  it("verifica todas as libs vinculadas do projeto e devolve o relatório na ordem da listagem", async () => {
    const repository = fakeRepository();
    const provider = fakeProvider();

    const report = await refreshProjectLibraries(repository, provider, input);

    expect(repository.findLinkedLibrariesByProjectId).toHaveBeenCalledWith(
      "project-1",
    );
    expect(provider.getPackage).toHaveBeenCalledTimes(3);
    expect(provider.getPackage).toHaveBeenCalledWith("tailwindcss");
    expect(report).toEqual({
      summary: { refreshed: 3, failed: 0 },
      items: [
        {
          libraryId: "library-react",
          name: "react",
          packageName: "react",
          status: "refreshed",
          latestVersion: "2.0.0",
          reason: null,
          error: null,
        },
        {
          libraryId: "library-tailwind css",
          name: "tailwind css",
          packageName: "tailwindcss",
          status: "refreshed",
          latestVersion: "2.0.0",
          reason: null,
          error: null,
        },
        {
          libraryId: "library-zod",
          name: "zod",
          packageName: "zod",
          status: "refreshed",
          latestVersion: "2.0.0",
          reason: null,
          error: null,
        },
      ],
    });
    // verificar não mexe em updatedAt (mesma regra do refresh individual)
    expect(repository.updateLibraryPackage).toHaveBeenCalledWith(
      "library-react",
      expect.objectContaining({ latestVersion: "2.0.0" }),
      { touchUpdatedAt: false },
    );
  });

  it("projeto sem lib vinculada responde relatório vazio sem chamar o npm", async () => {
    const repository = fakeRepository({}, []);
    const provider = fakeProvider();

    const report = await refreshProjectLibraries(repository, provider, input);

    expect(report).toEqual({
      summary: { refreshed: 0, failed: 0 },
      items: [],
    });
    expect(provider.getPackage).not.toHaveBeenCalled();
  });

  it("falha de uma lib vira item 'failed' com reason e mensagem, sem derrubar as outras", async () => {
    const repository = fakeRepository();
    const provider = fakeProvider(async (name) => {
      if (name === "tailwindcss") throw new NpmPackageNotFoundError(name);
      if (name === "zod") throw new InvalidNpmPackageNameError(name);
      return info(name, "19.0.0");
    });

    const report = await refreshProjectLibraries(repository, provider, input);

    expect(report.summary).toEqual({ refreshed: 1, failed: 2 });
    expect(
      report.items.map((item) => [item.name, item.status, item.reason]),
    ).toEqual([
      ["react", "refreshed", null],
      ["tailwind css", "failed", "notFound"],
      ["zod", "failed", "invalidName"],
    ]);
    expect(report.items[1]).toMatchObject({
      latestVersion: null,
      error: 'Pacote "tailwindcss" não encontrado no npm',
    });
    expect(repository.updateLibraryPackage).toHaveBeenCalledOnce();
  });

  it("lib desvinculada ou excluída no meio da verificação vira 'unlinked'", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn(async (id: string) =>
        id === "library-react"
          ? undefined
          : id === "library-zod"
            ? { ...detail("zod"), ecosystem: null, packageName: null }
            : detail("tailwind css", "tailwindcss"),
      ),
    });
    const provider = fakeProvider();

    const report = await refreshProjectLibraries(repository, provider, input);

    expect(report.items.map((item) => [item.name, item.reason])).toEqual([
      ["react", "unlinked"],
      ["tailwind css", null],
      ["zod", "unlinked"],
    ]);
  });

  it("no primeiro 'npm indisponível', as libs ainda não iniciadas falham como 'unavailable' sem chamar o npm", async () => {
    const linked = Array.from({ length: 12 }, (_, i) => linkedRow(`lib-${i}`));
    const repository = fakeRepository({}, linked);
    const provider = fakeProvider(async () => {
      throw new NpmRegistryUnavailableError();
    });

    const report = await refreshProjectLibraries(repository, provider, input);

    // só o primeiro lote em paralelo chega a chamar o npm
    expect(provider.getPackage).toHaveBeenCalledTimes(REFRESH_CONCURRENCY);
    expect(report.summary).toEqual({ refreshed: 0, failed: 12 });
    expect(report.items.every((item) => item.reason === "unavailable")).toBe(
      true,
    );
    expect(report.items[11].error).toBe(
      new NpmRegistryUnavailableError().message,
    );
  });

  it("as já verificadas antes do npm cair ficam gravadas e 'refreshed'", async () => {
    const linked = Array.from({ length: 8 }, (_, i) => linkedRow(`lib-${i}`));
    const repository = fakeRepository({}, linked);
    const provider = fakeProvider(async (name) => {
      if (name === "lib-0") throw new NpmRegistryUnavailableError();
      return info(name);
    });

    const report = await refreshProjectLibraries(repository, provider, input);

    // lib-1..lib-4 já estavam em andamento quando lib-0 falhou
    expect(report.items.map((item) => item.status)).toEqual([
      "failed",
      "refreshed",
      "refreshed",
      "refreshed",
      "refreshed",
      "failed",
      "failed",
      "failed",
    ]);
    expect(provider.getPackage).toHaveBeenCalledTimes(REFRESH_CONCURRENCY);
  });

  it(`nunca tem mais de ${REFRESH_CONCURRENCY} consultas ao npm em andamento`, async () => {
    const linked = Array.from({ length: 23 }, (_, i) => linkedRow(`lib-${i}`));
    const repository = fakeRepository({}, linked);
    let inFlight = 0;
    let peak = 0;
    const provider = fakeProvider(async (name) => {
      inFlight += 1;
      peak = Math.max(peak, inFlight);
      await new Promise((resolve) => setTimeout(resolve, 1));
      inFlight -= 1;
      return info(name);
    });

    const report = await refreshProjectLibraries(repository, provider, input);

    expect(peak).toBe(REFRESH_CONCURRENCY);
    expect(provider.getPackage).toHaveBeenCalledTimes(23);
    expect(report.summary).toEqual({ refreshed: 23, failed: 0 });
  });

  it("erro inesperado (ex: banco) sobe sem tradução", async () => {
    const boom = new Error("conexão caiu");
    const repository = fakeRepository({
      updateLibraryPackage: vi.fn().mockRejectedValue(boom),
    });

    await expect(
      refreshProjectLibraries(repository, fakeProvider(), input),
    ).rejects.toBe(boom);
  });

  it.each([
    ["não existe", undefined],
    ["é de outro usuário", { ...project, userId: "user-2" }],
  ])(
    "lança ProjectNotFoundError quando o projeto %s, sem listar libs nem chamar o npm",
    async (_case, found) => {
      const repository = fakeRepository({
        findProjectById: vi.fn().mockResolvedValue(found),
      });
      const provider = fakeProvider();

      await expect(
        refreshProjectLibraries(repository, provider, input),
      ).rejects.toBeInstanceOf(ProjectNotFoundError);
      expect(repository.findLinkedLibrariesByProjectId).not.toHaveBeenCalled();
      expect(provider.getPackage).not.toHaveBeenCalled();
    },
  );
});
