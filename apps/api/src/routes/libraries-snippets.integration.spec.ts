import { describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { librarySnippets } from "@devlib/db";
import { buildServer } from "../server";
import { getTestDb } from "../../test/integration/test-db";
import { bearer, signUp } from "../../test/integration/http";

const PASSWORD = "senha-forte-123";

type App = ReturnType<typeof buildServer>;

async function createLibrary(app: App, token: string, name: string) {
  const response = await app.inject({
    method: "POST",
    url: "/libraries",
    headers: bearer(token),
    payload: { name },
  });
  expect(response.statusCode).toBe(201);
  return response.json<{ id: string }>().id;
}

function putSnippets(
  app: App,
  token: string,
  libraryId: string,
  snippets: { title: string; content: string }[],
) {
  return app.inject({
    method: "PUT",
    url: `/libraries/${libraryId}/snippets`,
    headers: bearer(token),
    payload: { snippets },
  });
}

function getSnippets(app: App, token: string, libraryId: string) {
  return app.inject({
    method: "GET",
    url: `/libraries/${libraryId}/snippets`,
    headers: bearer(token),
  });
}

describe("snippets da biblioteca (Postgres real)", () => {
  it("grava na ordem, o GET devolve igual e um novo PUT substitui a lista inteira", async () => {
    const app = buildServer();
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    const libraryId = await createLibrary(app, ana.accessToken, "drizzle-orm");
    const config =
      "export default defineConfig({\n  dialect: 'postgresql',\n});\n";

    const first = await putSnippets(app, ana.accessToken, libraryId, [
      { title: "drizzle.config.ts", content: config },
      { title: "src/db/index.ts", content: "  export const db = drizzle();" },
    ]);
    expect(first.statusCode).toBe(200);

    const listed = await getSnippets(app, ana.accessToken, libraryId);
    expect(
      listed
        .json<{ title: string; content: string; position: number }[]>()
        .map(({ title, content, position }) => ({ title, content, position })),
    ).toEqual([
      { title: "drizzle.config.ts", content: config, position: 0 },
      {
        title: "src/db/index.ts",
        content: "  export const db = drizzle();",
        position: 1,
      },
    ]);

    // troca a ordem e remove um: as posições recomeçam de 0
    const second = await putSnippets(app, ana.accessToken, libraryId, [
      { title: "schema.ts", content: "export const users = pgTable();" },
      { title: "drizzle.config.ts", content: config },
    ]);
    expect(second.statusCode).toBe(200);

    const rows = await getTestDb()
      .select()
      .from(librarySnippets)
      .where(eq(librarySnippets.libraryId, libraryId));
    expect(
      rows
        .map(({ title, position }) => ({ title, position }))
        .sort((a, b) => a.position - b.position),
    ).toEqual([
      { title: "schema.ts", position: 0 },
      { title: "drizzle.config.ts", position: 1 },
    ]);

    const cleared = await putSnippets(app, ana.accessToken, libraryId, []);
    expect(cleared.json()).toEqual([]);
    const afterClear = await getSnippets(app, ana.accessToken, libraryId);
    expect(afterClear.json()).toEqual([]);
  });

  it("apagar a biblioteca apaga os snippets junto (cascade)", async () => {
    const app = buildServer();
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    const libraryId = await createLibrary(app, ana.accessToken, "zod");
    await putSnippets(app, ana.accessToken, libraryId, [
      { title: "schema.ts", content: "z.object({})" },
    ]);

    const deleted = await app.inject({
      method: "DELETE",
      url: `/libraries/${libraryId}`,
      headers: bearer(ana.accessToken),
    });
    expect(deleted.statusCode).toBe(204);

    const rows = await getTestDb()
      .select()
      .from(librarySnippets)
      .where(eq(librarySnippets.libraryId, libraryId));
    expect(rows).toEqual([]);
  });

  it("snippets de uma biblioteca não aparecem em outra", async () => {
    const app = buildServer();
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    const drizzleId = await createLibrary(app, ana.accessToken, "drizzle-orm");
    const zodId = await createLibrary(app, ana.accessToken, "zod");
    await putSnippets(app, ana.accessToken, drizzleId, [
      { title: "drizzle.config.ts", content: "a" },
    ]);
    await putSnippets(app, ana.accessToken, zodId, [
      { title: "schema.ts", content: "b" },
    ]);

    const listed = await getSnippets(app, ana.accessToken, zodId);
    expect(
      listed.json<{ title: string }[]>().map(({ title }) => title),
    ).toEqual(["schema.ts"]);
  });
});
