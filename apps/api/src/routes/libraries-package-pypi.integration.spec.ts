import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { insertLibrary } from "../../test/integration/test-db";
import { bearer, createProject, signUp } from "../../test/integration/http";
import { normalizePypiPackageName } from "../providers/pypi.provider";

const PASSWORD = "senha-forte-123";

// os registries são os únicos simulados: repositórios e banco são os reais
function fakeRegistry(latestVersion: string) {
  return {
    getPackage: vi.fn(async (name: string) => ({
      name,
      latestVersion,
      deprecated: null,
      description: null,
      license: null,
      homepageUrl: null,
      repositoryUrl: null,
      peerDependencies: [],
    })),
  };
}

async function setup({ pypiLatest = "8.2.1" } = {}) {
  const npm = fakeRegistry("5.0.0");
  const base = fakeRegistry(pypiLatest);
  const pypi = {
    getPackage: vi.fn((name: string) =>
      base.getPackage(normalizePypiPackageName(name)),
    ),
  };
  const app = buildServer({ npmProvider: npm, pypiProvider: pypi });
  const ana = await signUp(app, "ana@example.com", PASSWORD);
  const call = (
    method: "GET" | "PUT" | "POST",
    url: string,
    payload?: object,
  ) => app.inject({ method, url, headers: bearer(ana.accessToken), payload });
  return { app, ana, npm, pypi, call };
}

describe("vínculo com o PyPI (Postgres real)", () => {
  it("o mesmo nome no npm e no PyPI são pacotes diferentes; grafias do mesmo pacote PyPI, não", async () => {
    const { call } = await setup();
    const redisJs = await insertLibrary("redis");
    const redisPy = await insertLibrary("redis-py");
    const other = await insertLibrary("outra");
    const link = (id: string, ecosystem: string, packageName: string) =>
      call("PUT", `/libraries/${id}/package`, { ecosystem, packageName });

    expect((await link(redisJs.id, "npm", "redis")).statusCode).toBe(200);
    expect((await link(redisPy.id, "pypi", "redis")).statusCode).toBe(200);

    const conflict = await link(other.id, "pypi", "Redis");
    expect(conflict.statusCode).toBe(409);
    expect(conflict.json().error).toMatch(/biblioteca "redis-py"/);
  });

  it("trocar o vínculo de npm pra PyPI apaga os pacotes complementares", async () => {
    const { call } = await setup();
    const library = await insertLibrary("redis");
    const url = `/libraries/${library.id}`;
    await call("PUT", `${url}/package`, {
      ecosystem: "npm",
      packageName: "redis",
    });
    const saved = await call("PUT", `${url}/companion-packages`, {
      companionPackages: [{ packageName: "ioredis", dev: false }],
    });
    expect(saved.statusCode).toBe(200);

    const relinked = await call("PUT", `${url}/package`, {
      ecosystem: "pypi",
      packageName: "redis",
    });

    expect(relinked.json().companionPackages).toEqual([]);
    expect((await call("GET", url)).json()).toMatchObject({
      package: { ecosystem: "pypi", name: "redis", latestVersion: "8.2.1" },
      companionPackages: [],
    });
  });

  it("'Verificar versões' do projeto inclui as bibliotecas PyPI", async () => {
    const { app, ana, npm, pypi, call } = await setup();
    const project = await createProject(app, ana.accessToken, "Alfa");
    for (const [name, ecosystem] of [
      ["react", "npm"],
      ["django", "pypi"],
    ]) {
      const library = await insertLibrary(name);
      await call("PUT", `/libraries/${library.id}/package`, {
        ecosystem,
        packageName: name,
      });
      await call("POST", `/projects/${project.id}/libraries`, {
        libraryId: library.id,
      });
    }
    npm.getPackage.mockClear();
    pypi.getPackage.mockClear();

    const response = await call(
      "POST",
      `/projects/${project.id}/libraries/refresh`,
    );

    expect(response.json().summary).toEqual({ refreshed: 2, failed: 0 });
    expect(npm.getPackage.mock.calls).toEqual([["react"]]);
    expect(pypi.getPackage.mock.calls).toEqual([["django"]]);
  });

  it("status usa as versões do Python na aba do projeto, na Home, no filtro e nas contagens", async () => {
    const { app, ana, call } = await setup({ pypiLatest: "5.2" });
    const alfa = await createProject(app, ana.accessToken, "Alfa");
    const beta = await createProject(app, ana.accessToken, "Beta");
    const django = await insertLibrary("django");
    await call("PUT", `/libraries/${django.id}/package`, {
      ecosystem: "pypi",
      packageName: "django",
    });
    for (const [project, version] of [
      [alfa, ">=4.2,<5"],
      [beta, "==5.1"],
    ] as const) {
      const response = await call("POST", `/projects/${project.id}/libraries`, {
        libraryId: django.id,
        version,
      });
      expect(response.statusCode).toBe(201);
    }

    const inAlfa = await call("GET", `/projects/${alfa.id}/libraries`);
    expect(inAlfa.json()).toMatchObject([
      { name: "django", status: "outdated", latestVersion: "5.2" },
    ]);
    const inBeta = await call("GET", `/projects/${beta.id}/libraries`);
    expect(inBeta.json()).toMatchObject([{ status: "up_to_date" }]);

    const catalog = await call("GET", "/libraries/catalog?status=outdated");
    expect(catalog.json().items).toMatchObject([
      {
        name: "django",
        status: "outdated",
        outdatedProjects: [{ name: "Alfa", version: ">=4.2,<5" }],
      },
    ]);
    const facets = await call("GET", "/libraries/catalog/facets");
    expect(facets.json().statusCounts).toEqual({
      up_to_date: 0,
      outdated: 1,
      deprecated: 0,
    });
  });
});
