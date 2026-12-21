import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { libraryCompanionPackages } from "@devlib/db";
import { buildServer } from "../server";
import { getTestDb, insertLibrary } from "../../test/integration/test-db";
import { bearer, signUp } from "../../test/integration/http";

const PASSWORD = "senha-forte-123";

// o npm é o único simulado (vincular consulta o provider): repositórios e
// banco são os reais
function fakeNpm() {
  return {
    getPackage: vi.fn(async (name: string) => ({
      name,
      latestVersion: "1.0.0",
      deprecated: null,
      description: null,
      license: null,
      homepageUrl: null,
      repositoryUrl: null,
      peerDependencies: [],
    })),
  };
}

async function setup() {
  const app = buildServer({ npmProvider: fakeNpm() });
  const ana = await signUp(app, "ana@example.com", PASSWORD);
  const drizzle = await insertLibrary("Drizzle ORM");
  const call = (
    method: "GET" | "PUT" | "POST" | "DELETE",
    url: string,
    payload?: object,
  ) => app.inject({ method, url, headers: bearer(ana.accessToken), payload });
  const link = () =>
    call("PUT", `/libraries/${drizzle.id}/package`, {
      ecosystem: "npm",
      packageName: "drizzle-orm",
    });
  const putCompanions = (
    companionPackages: { packageName: string; dev?: boolean }[],
  ) =>
    call("PUT", `/libraries/${drizzle.id}/companion-packages`, {
      companionPackages,
    });
  return { drizzle, call, link, putCompanions };
}

async function storedRows(libraryId: string) {
  return getTestDb()
    .select()
    .from(libraryCompanionPackages)
    .where(eq(libraryCompanionPackages.libraryId, libraryId));
}

describe("pacotes complementares da biblioteca (Postgres real)", () => {
  it("grava na ordem, o GET /libraries/:id devolve igual e um novo PUT substitui a lista", async () => {
    const { drizzle, call, link, putCompanions } = await setup();
    expect((await link()).statusCode).toBe(200);

    const first = await putCompanions([
      { packageName: "pg" },
      { packageName: "drizzle-kit", dev: true },
    ]);
    expect(first.statusCode).toBe(200);

    const detail = await call("GET", `/libraries/${drizzle.id}`);
    expect(detail.json().companionPackages).toEqual([
      { packageName: "pg", dev: false },
      { packageName: "drizzle-kit", dev: true },
    ]);

    const second = await putCompanions([
      { packageName: "@types/pg", dev: true },
    ]);
    expect(second.json()).toEqual([{ packageName: "@types/pg", dev: true }]);
    expect(await storedRows(drizzle.id)).toHaveLength(1);

    const cleared = await putCompanions([]);
    expect(cleared.json()).toEqual([]);
    expect(await storedRows(drizzle.id)).toHaveLength(0);
  });

  it("409 sem vínculo npm e 400 com o pacote vinculado, sem gravar", async () => {
    const { drizzle, link, putCompanions } = await setup();

    const unlinked = await putCompanions([{ packageName: "pg" }]);
    expect(unlinked.statusCode).toBe(409);

    await link();
    const self = await putCompanions([{ packageName: "drizzle-orm" }]);
    expect(self.statusCode).toBe(400);
    expect(await storedRows(drizzle.id)).toHaveLength(0);
  });

  it("verificar devolve os complementares; desvincular apaga os complementares junto", async () => {
    const { drizzle, call, link, putCompanions } = await setup();
    await link();
    await putCompanions([{ packageName: "pg" }]);

    const refreshed = await call(
      "POST",
      `/libraries/${drizzle.id}/package/refresh`,
    );
    expect(refreshed.json().companionPackages).toEqual([
      { packageName: "pg", dev: false },
    ]);

    const unlinked = await call("DELETE", `/libraries/${drizzle.id}/package`);
    expect(unlinked.statusCode).toBe(200);
    expect(unlinked.json().companionPackages).toEqual([]);
    expect(await storedRows(drizzle.id)).toHaveLength(0);
  });

  it("excluir a biblioteca apaga os complementares (cascade)", async () => {
    const { drizzle, call, link, putCompanions } = await setup();
    await link();
    await putCompanions([{ packageName: "pg" }]);

    const deleted = await call("DELETE", `/libraries/${drizzle.id}`);
    expect(deleted.statusCode).toBe(204);
    expect(await storedRows(drizzle.id)).toHaveLength(0);
  });
});
