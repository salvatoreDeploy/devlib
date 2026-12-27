import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { libraries } from "@devlib/db";
import { buildServer } from "../server";
import { getTestDb, insertLibrary } from "../../test/integration/test-db";
import { bearer, createProject, signUp } from "../../test/integration/http";

// separado de libraries-catalog.integration.spec.ts: cada buildServer() abre
// pools que só fecham com o processo do arquivo, e tudo junto passa das 100
// conexões do Postgres

const PASSWORD = "senha-forte-123";

type App = ReturnType<typeof buildServer>;

type CatalogResponse = {
  items: { name: string }[];
  total: number;
  page: number;
  pageSize: number;
};

type FacetsResponse = {
  statusCounts: { up_to_date: number; outdated: number; deprecated: number };
};

async function get<T>(app: App, token: string, url: string) {
  const response = await app.inject({
    method: "GET",
    url,
    headers: bearer(token),
  });
  expect(response.statusCode).toBe(200);
  return response.json<T>();
}

function catalog(app: App, token: string, query = "") {
  return get<CatalogResponse>(app, token, `/libraries/catalog${query}`);
}

function facets(app: App, token: string) {
  return get<FacetsResponse>(app, token, "/libraries/catalog/facets");
}

function names(body: CatalogResponse) {
  return body.items.map((item) => item.name);
}

async function setPackageMetadata(
  libraryId: string,
  data: { latestVersion: string; deprecated?: string },
) {
  await getTestDb()
    .update(libraries)
    .set({
      ecosystem: "npm",
      packageName: `pkg-${libraryId}`,
      latestVersion: data.latestVersion,
      deprecated: data.deprecated ?? null,
      packageCheckedAt: new Date(),
    })
    .where(eq(libraries.id, libraryId));
}

async function associateWithVersion(
  app: App,
  token: string,
  projectId: string,
  libraryId: string,
  version?: string,
) {
  const response = await app.inject({
    method: "POST",
    url: `/projects/${projectId}/libraries`,
    headers: bearer(token),
    payload: { libraryId, ...(version && { version }) },
  });
  expect(response.statusCode).toBe(201);
}

describe("GET /libraries/catalog — status (Postgres real)", () => {
  it("pior status só entre os projetos do usuário, com os projetos em que está atrás; sem uso ou sem dado, null", async () => {
    const app = buildServer();
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    const bruno = await signUp(app, "bruno@example.com", PASSWORD);
    const alfa = await createProject(app, ana.accessToken, "Alfa");
    const beta = await createProject(app, ana.accessToken, "Beta");
    const gama = await createProject(app, bruno.accessToken, "Gama");

    const react = await insertLibrary("react");
    const request = await insertLibrary("request");
    const zod = await insertLibrary("zod");
    const lodash = await insertLibrary("lodash");
    await setPackageMetadata(react.id, { latestVersion: "19.1.0" });
    await setPackageMetadata(request.id, {
      latestVersion: "2.88.2",
      deprecated: "request has been deprecated",
    });
    await setPackageMetadata(lodash.id, { latestVersion: "4.17.21" });

    await associateWithVersion(app, ana.accessToken, alfa.id, react.id, "^18.2.0");
    await associateWithVersion(app, ana.accessToken, beta.id, react.id, "^19.0.0");
    await associateWithVersion(app, ana.accessToken, beta.id, request.id);
    await associateWithVersion(app, ana.accessToken, alfa.id, zod.id, "^3.0.0");
    // só Bruno usa lodash, e atrás: não conta pra Ana
    await associateWithVersion(app, bruno.accessToken, gama.id, lodash.id, "^3.0.0");
    await associateWithVersion(app, bruno.accessToken, gama.id, react.id, "^17.0.0");

    const body = await app.inject({
      method: "GET",
      url: "/libraries/catalog",
      headers: bearer(ana.accessToken),
    });
    expect(body.statusCode).toBe(200);
    const byName = Object.fromEntries(
      body
        .json<{ items: Record<string, unknown>[] }>()
        .items.map((item) => [item.name, item]),
    );

    expect(byName.react).toMatchObject({
      status: "outdated",
      latestVersion: "19.1.0",
      outdatedProjects: [{ id: alfa.id, name: "Alfa", version: "^18.2.0" }],
    });
    expect(byName.request).toMatchObject({
      status: "deprecated",
      latestVersion: "2.88.2",
      outdatedProjects: [],
    });
    expect(byName.zod).toMatchObject({
      status: null,
      latestVersion: null,
      outdatedProjects: [],
    });
    expect(byName.lodash).toMatchObject({
      status: null,
      latestVersion: "4.17.21",
      outdatedProjects: [],
    });
  });
});

// Ana: react (atrás em Alfa, em dia em Beta), request (depreciada), vite (em
// dia), zod (sem vínculo). Bruno: react em dia e lodash atrás. moment é
// depreciada, mas ninguém usa.
async function setupStatus() {
  const app = buildServer();
  const ana = await signUp(app, "ana@example.com", PASSWORD);
  const bruno = await signUp(app, "bruno@example.com", PASSWORD);
  const alfa = await createProject(app, ana.accessToken, "Alfa");
  const beta = await createProject(app, ana.accessToken, "Beta");
  const gama = await createProject(app, bruno.accessToken, "Gama");

  const react = await insertLibrary("react");
  const request = await insertLibrary("request");
  const vite = await insertLibrary("vite");
  const zod = await insertLibrary("zod");
  const lodash = await insertLibrary("lodash");
  const moment = await insertLibrary("moment");
  await setPackageMetadata(react.id, { latestVersion: "19.1.0" });
  await setPackageMetadata(request.id, {
    latestVersion: "2.88.2",
    deprecated: "request has been deprecated",
  });
  await setPackageMetadata(vite.id, { latestVersion: "7.1.0" });
  await setPackageMetadata(lodash.id, { latestVersion: "4.17.21" });
  await setPackageMetadata(moment.id, {
    latestVersion: "2.30.1",
    deprecated: "use outra",
  });

  const asAna = (projectId: string, libraryId: string, version?: string) =>
    associateWithVersion(app, ana.accessToken, projectId, libraryId, version);
  const asBruno = (projectId: string, libraryId: string, version?: string) =>
    associateWithVersion(app, bruno.accessToken, projectId, libraryId, version);
  await asAna(alfa.id, react.id, "^18.2.0");
  await asAna(beta.id, react.id, "^19.0.0");
  await asAna(alfa.id, request.id);
  await asAna(alfa.id, vite.id, "^7.0.0");
  await asAna(alfa.id, zod.id, "^3.0.0");
  await asBruno(gama.id, react.id, "^19.0.0");
  await asBruno(gama.id, lodash.id, "^3.0.0");

  return { app, ana, bruno, alfa };
}

describe("GET /libraries/catalog — filtro status (Postgres real)", () => {
  it("filtra pelo pior status nos projetos de cada usuário, sem misturar os dos outros", async () => {
    const { app, ana, bruno } = await setupStatus();
    const filtered = async (token: string, status: string) =>
      names(await catalog(app, token, `?status=${status}`));

    expect(await filtered(ana.accessToken, "up_to_date")).toEqual(["vite"]);
    expect(await filtered(ana.accessToken, "outdated")).toEqual(["react"]);
    // moment é depreciada, mas a Ana não usa
    expect(await filtered(ana.accessToken, "deprecated")).toEqual(["request"]);

    expect(await filtered(bruno.accessToken, "up_to_date")).toEqual(["react"]);
    expect(await filtered(bruno.accessToken, "outdated")).toEqual(["lodash"]);
    expect(await filtered(bruno.accessToken, "deprecated")).toEqual([]);
  });

  it("combina com os outros filtros", async () => {
    const { app, ana } = await setupStatus();

    expect(
      names(await catalog(app, ana.accessToken, "?status=outdated&q=REA")),
    ).toEqual(["react"]);
    expect(
      await catalog(app, ana.accessToken, "?status=outdated&q=vite"),
    ).toMatchObject({ items: [], total: 0 });
    expect(
      await catalog(app, ana.accessToken, "?status=outdated&usage=unused"),
    ).toMatchObject({ items: [], total: 0 });
  });

  it("pagina só dentro do status filtrado, com total do filtro", async () => {
    const { app, ana, alfa } = await setupStatus();
    for (let i = 1; i <= 11; i++) {
      const lib = await insertLibrary(`lib-${String(i).padStart(2, "0")}`);
      await setPackageMetadata(lib.id, { latestVersion: "2.0.0" });
      await associateWithVersion(
        app,
        ana.accessToken,
        alfa.id,
        lib.id,
        "^1.0.0",
      );
    }

    const second = await catalog(
      app,
      ana.accessToken,
      "?status=outdated&page=2",
    );

    // 11 libs + react
    expect(second).toMatchObject({ total: 12, page: 2, pageSize: 10 });
    expect(names(second)).toEqual(["lib-11", "react"]);
  });
});

describe("GET /libraries/catalog/facets — statusCounts (Postgres real)", () => {
  it("statusCounts é por usuário e bate com o total de cada filtro status", async () => {
    const { app, ana, bruno } = await setupStatus();

    const { statusCounts } = await facets(app, ana.accessToken);

    expect(statusCounts).toEqual({ up_to_date: 1, outdated: 1, deprecated: 1 });
    for (const [status, total] of Object.entries(statusCounts)) {
      expect(
        (await catalog(app, ana.accessToken, `?status=${status}`)).total,
      ).toBe(total);
    }
    expect((await facets(app, bruno.accessToken)).statusCounts).toEqual({
      up_to_date: 1,
      outdated: 1,
      deprecated: 0,
    });
  });
});
