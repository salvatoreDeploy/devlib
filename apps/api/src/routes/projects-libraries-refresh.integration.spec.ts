import { describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { libraries } from "@devlib/db";
import { buildServer } from "../server";
import { getTestDb } from "../../test/integration/test-db";
import { bearer, createProject, signUp } from "../../test/integration/http";
import {
  NpmPackageNotFoundError,
  type NpmPackageInfo,
} from "../providers/npm.provider";

const PASSWORD = "senha-forte-123";

// o npm é o único simulado: repositórios e banco são os reais
function fakeNpm(latest: Record<string, string>) {
  return {
    getPackage: vi.fn(async (name: string): Promise<NpmPackageInfo> => {
      if (!latest[name]) {
        throw new NpmPackageNotFoundError(name);
      }
      return {
        name,
        latestVersion: latest[name],
        deprecated: null,
        description: null,
        license: "MIT",
        homepageUrl: null,
        repositoryUrl: null,
        peerDependencies: [],
      };
    }),
  };
}

describe("verificação em lote das libs do projeto (Postgres real)", () => {
  it("verifica as libs vinculadas do projeto (vínculo vindo do import) e grava os metadados; falha por lib no relatório", async () => {
    const npm = fakeNpm({ react: "19.1.0", zod: "4.0.0" });
    const app = buildServer({ npmProvider: npm });
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    const project = await createProject(app, ana.accessToken, "DevLib");

    // "Tailwind CSS" entra sem vínculo (nome inválido pro npm) e fica de fora
    const imported = await app.inject({
      method: "POST",
      url: `/projects/${project.id}/libraries/import`,
      headers: bearer(ana.accessToken),
      payload: {
        items: [
          { name: "react", version: "^18.3.1" },
          { name: "zod" },
          { name: "pacote-que-sumiu" },
          { name: "Tailwind CSS" },
        ],
      },
    });
    expect(imported.statusCode).toBe(200);

    const response = await app.inject({
      method: "POST",
      url: `/projects/${project.id}/libraries/refresh`,
      headers: bearer(ana.accessToken),
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().summary).toEqual({ refreshed: 2, failed: 1 });
    expect(
      response
        .json()
        .items.map((item: { name: string; status: string }) => [
          item.name,
          item.status,
        ]),
    ).toEqual([
      ["pacote-que-sumiu", "failed"],
      ["react", "refreshed"],
      ["zod", "refreshed"],
    ]);
    expect(npm.getPackage).toHaveBeenCalledTimes(3);

    const [react] = await getTestDb()
      .select()
      .from(libraries)
      .where(eq(libraries.name, "react"));
    expect(react.latestVersion).toBe("19.1.0");
    expect(react.license).toBe("MIT");
    expect(react.packageCheckedAt).toBeInstanceOf(Date);

    const [missing] = await getTestDb()
      .select()
      .from(libraries)
      .where(eq(libraries.name, "pacote-que-sumiu"));
    // falha não apaga o vínculo nem grava metadados
    expect(missing.packageName).toBe("pacote-que-sumiu");
    expect(missing.packageCheckedAt).toBeNull();
  });

  it("responde 404 para projeto de outro usuário e não chama o npm", async () => {
    const npm = fakeNpm({});
    const app = buildServer({ npmProvider: npm });
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    const bia = await signUp(app, "bia@example.com", PASSWORD);
    const project = await createProject(app, ana.accessToken, "DevLib");

    const response = await app.inject({
      method: "POST",
      url: `/projects/${project.id}/libraries/refresh`,
      headers: bearer(bia.accessToken),
    });

    expect(response.statusCode).toBe(404);
    expect(npm.getPackage).not.toHaveBeenCalled();
  });
});
