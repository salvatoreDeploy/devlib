import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users, type UserRole } from "@devlib/db";
import { buildServer } from "../server";
import { getTestDb } from "../../test/integration/test-db";
import { bearer, signUp } from "../../test/integration/http";

const PASSWORD = "senha-forte-123";
const complete = {
  title: "Guia de ORM",
  category: "guides",
  summary: "Resumo",
  body: "# Corpo",
};

async function setup() {
  const app = buildServer();

  async function signUpAs(role: UserRole) {
    const { userId, accessToken } = await signUp(
      app,
      `${role}-${Math.random()}@example.com`,
      PASSWORD,
    );
    await getTestDb().update(users).set({ role }).where(eq(users.id, userId));

    const request = (
      method: "GET" | "POST" | "PATCH" | "DELETE",
      path = "",
      payload?: object,
    ) =>
      app.inject({
        method,
        url: `/admin/articles${path}`,
        headers: bearer(accessToken),
        payload,
      });
    return { userId, request };
  }

  return { signUpAs };
}

describe("/admin/articles (Postgres real)", () => {
  it("cria, publica, trava o slug, despublica e exclui", async () => {
    const { signUpAs } = await setup();
    const { request, userId } = await signUpAs("author");

    const created = await request("POST", "", complete);
    expect(created.statusCode).toBe(201);
    const { id } = created.json();
    expect(created.json()).toMatchObject({
      ...complete,
      authorId: userId,
      slug: "guia-de-orm",
      status: "draft",
      publishedAt: null,
    });

    const published = await request("POST", `/${id}/publish`);
    expect(published.json().status).toBe("published");

    expect((await request("PATCH", `/${id}`, { slug: "x" })).statusCode).toBe(
      409,
    );
    expect((await request("PATCH", `/${id}`, { body: "" })).statusCode).toBe(
      409,
    );

    const unpublished = await request("POST", `/${id}/unpublish`);
    expect(unpublished.json()).toMatchObject({
      status: "draft",
      publishedAt: published.json().publishedAt,
    });

    expect((await request("DELETE", `/${id}`)).statusCode).toBe(204);
    expect((await request("GET", `/${id}`)).statusCode).toBe(404);
  });

  it("cada autor vê só os próprios; o admin vê e edita os de todos, sem virar autor", async () => {
    const { signUpAs } = await setup();
    const ana = await signUpAs("author");
    const bia = await signUpAs("author");
    const admin = await signUpAs("admin");
    const { id } = (await ana.request("POST", "", complete)).json();
    await bia.request("POST", "", { ...complete, title: "Outro" });

    expect((await ana.request("GET")).json().total).toBe(1);
    expect((await admin.request("GET")).json().total).toBe(2);
    expect((await bia.request("GET", `/${id}`)).statusCode).toBe(404);
    expect((await bia.request("DELETE", `/${id}`)).statusCode).toBe(404);

    const edited = await admin.request("PATCH", `/${id}`, { title: "Revisto" });
    expect(edited.json()).toMatchObject({
      title: "Revisto",
      authorId: ana.userId,
    });
  });

  it("slug escolhido e repetido responde 409; o gerado ganha número", async () => {
    const { signUpAs } = await setup();
    const { request } = await signUpAs("author");
    await request("POST", "", complete);

    expect((await request("POST", "", complete)).json().slug).toBe(
      "guia-de-orm-2",
    );
    expect(
      (await request("POST", "", { ...complete, slug: "guia-de-orm" }))
        .statusCode,
    ).toBe(409);
  });

  it("id que não é UUID responde 404", async () => {
    const { signUpAs } = await setup();
    const { request } = await signUpAs("author");

    expect((await request("GET", "/nao-e-uuid")).statusCode).toBe(404);
  });
});
