import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { eq } from "drizzle-orm";
import { libraries } from "@devlib/db";
import { getTestDb, insertLibrary } from "../../test/integration/test-db";
import { bearer, signUp } from "../../test/integration/http";
import {
  NpmPackageNotFoundError,
  type NpmPackageInfo,
} from "../providers/npm.provider";

const PASSWORD = "senha-forte-123";

// o npm é o único simulado: repositórios e banco são os reais
function fakeNpm(byName: Record<string, Partial<NpmPackageInfo>>) {
  return {
    getPackage: vi.fn(async (name: string) => {
      const info = byName[name];
      if (!info) {
        throw new NpmPackageNotFoundError(name);
      }
      return {
        name,
        latestVersion: "1.0.0",
        deprecated: null,
        description: null,
        license: null,
        homepageUrl: null,
        repositoryUrl: null,
        peerDependencies: [],
        ...info,
      };
    }),
  };
}

async function setup(
  npm = fakeNpm({
    tailwindcss: { latestVersion: "4.1.0", license: "MIT" },
    request: {
      latestVersion: "2.88.2",
      deprecated: "request has been deprecated",
    },
  }),
) {
  const app = buildServer({ npmProvider: npm });
  const ana = await signUp(app, "ana@example.com", PASSWORD);
  const tailwind = await insertLibrary("tailwind css");
  const other = await insertLibrary("tailwindcss");
  const call = (
    method: "GET" | "PUT" | "POST" | "DELETE",
    url: string,
    payload?: object,
  ) => app.inject({ method, url, headers: bearer(ana.accessToken), payload });
  return { app, npm, tailwind, other, call };
}

describe("vínculo da biblioteca com o pacote npm (Postgres real)", () => {
  it("PUT grava o vínculo e os metadados; GET /libraries/:id devolve o bloco package", async () => {
    const { tailwind, call } = await setup();

    const linked = await call("PUT", `/libraries/${tailwind.id}/package`, {
      ecosystem: "npm",
      packageName: "tailwindcss",
    });
    const detail = await call("GET", `/libraries/${tailwind.id}`);

    expect(linked.statusCode).toBe(200);
    expect(detail.json().package).toMatchObject({
      ecosystem: "npm",
      name: "tailwindcss",
      latestVersion: "4.1.0",
      license: "MIT",
      deprecated: null,
    });
    expect(Date.parse(detail.json().package.checkedAt)).not.toBeNaN();
  });

  it("o mesmo pacote não pode ser vinculado a duas bibliotecas (409, citando a outra)", async () => {
    const { tailwind, other, call } = await setup();
    await call("PUT", `/libraries/${tailwind.id}/package`, {
      ecosystem: "npm",
      packageName: "tailwindcss",
    });

    const second = await call("PUT", `/libraries/${other.id}/package`, {
      ecosystem: "npm",
      packageName: "tailwindcss",
    });

    expect(second.statusCode).toBe(409);
    expect(second.json().error).toMatch(/biblioteca "tailwind css"/);
    expect(
      (await call("GET", `/libraries/${other.id}`)).json().package,
    ).toBeNull();
  });

  it("refresh grava a versão nova e a mensagem de deprecated", async () => {
    const npm = fakeNpm({ request: { latestVersion: "2.88.0" } });
    const { tailwind, call } = await setup(npm);
    await call("PUT", `/libraries/${tailwind.id}/package`, {
      ecosystem: "npm",
      packageName: "request",
    });
    npm.getPackage.mockResolvedValueOnce({
      name: "request",
      latestVersion: "2.88.2",
      deprecated: "request has been deprecated",
      description: null,
      license: "Apache-2.0",
      homepageUrl: null,
      repositoryUrl: null,
      peerDependencies: [],
    });

    const refreshed = await call(
      "POST",
      `/libraries/${tailwind.id}/package/refresh`,
    );

    expect(refreshed.statusCode).toBe(200);
    expect(refreshed.json().package).toMatchObject({
      latestVersion: "2.88.2",
      deprecated: "request has been deprecated",
      license: "Apache-2.0",
    });
  });

  it("peers do npm: gravados ao vincular, regravados no refresh, limpos ao desvincular", async () => {
    const npm = fakeNpm({
      tailwindcss: {
        peerDependencies: [
          { packageName: "postcss", versionRange: "^8", optional: false },
          { packageName: "@types/node", versionRange: "*", optional: true },
        ],
      },
    });
    const { tailwind, call } = await setup(npm);

    await call("PUT", `/libraries/${tailwind.id}/package`, {
      ecosystem: "npm",
      packageName: "tailwindcss",
    });
    const detail = await call("GET", `/libraries/${tailwind.id}`);
    expect(detail.json().package.peerDependencies).toEqual([
      { packageName: "postcss", versionRange: "^8", optional: false },
      { packageName: "@types/node", versionRange: "*", optional: true },
    ]);

    npm.getPackage.mockResolvedValueOnce({
      name: "tailwindcss",
      latestVersion: "4.2.0",
      deprecated: null,
      description: null,
      license: null,
      homepageUrl: null,
      repositoryUrl: null,
      peerDependencies: [],
    });
    const refreshed = await call(
      "POST",
      `/libraries/${tailwind.id}/package/refresh`,
    );
    expect(refreshed.json().package.peerDependencies).toEqual([]);

    const unlinked = await call("DELETE", `/libraries/${tailwind.id}/package`);
    expect(unlinked.json().package).toBeNull();
    const relinkedRow = await getTestDb()
      .select({ peerDependencies: libraries.peerDependencies })
      .from(libraries)
      .where(eq(libraries.id, tailwind.id));
    expect(relinkedRow[0].peerDependencies).toBeNull();
  });

  it("DELETE desvincula e libera o pacote pra outra biblioteca", async () => {
    const { tailwind, other, call } = await setup();
    await call("PUT", `/libraries/${tailwind.id}/package`, {
      ecosystem: "npm",
      packageName: "tailwindcss",
    });

    const unlinked = await call("DELETE", `/libraries/${tailwind.id}/package`);
    const relinked = await call("PUT", `/libraries/${other.id}/package`, {
      ecosystem: "npm",
      packageName: "tailwindcss",
    });

    expect(unlinked.statusCode).toBe(200);
    expect(unlinked.json().package).toBeNull();
    expect(relinked.statusCode).toBe(200);
  });

  it("pacote inexistente no npm responde 404 e não grava nada", async () => {
    const { tailwind, call } = await setup();

    const response = await call("PUT", `/libraries/${tailwind.id}/package`, {
      ecosystem: "npm",
      packageName: "nao-existe",
    });

    expect(response.statusCode).toBe(404);
    expect(
      (await call("GET", `/libraries/${tailwind.id}`)).json().package,
    ).toBeNull();
  });
});
