import { describe, expect, it } from "vitest";
import { users } from "@devlib/db";
import { makeAdmin } from "@devlib/db/src/make-admin";
import { eq } from "drizzle-orm";
import { buildServer } from "../server";
import { createUsersRepository } from "../repositories/users.repository";
import { createRefreshTokensRepository } from "../repositories/refresh-tokens.repository";
import { getTestDb } from "../../test/integration/test-db";
import { bearer, signUp, login } from "../../test/integration/http";

const PASSWORD = "senha-forte-123";

describe("GET/PATCH /users/me (Postgres real)", () => {
  it("GET retorna o perfil persistido no cadastro, sem passwordHash", async () => {
    const app = buildServer();
    const session = await signUp(app, "ana@example.com", PASSWORD);

    const response = await app.inject({
      method: "GET",
      url: "/users/me",
      headers: bearer(session.accessToken),
    });

    expect(response.statusCode).toBe(200);
    const body = response.json();
    expect(body).toMatchObject({
      id: session.userId,
      email: "ana@example.com",
      name: null,
      avatarUrl: null,
      role: "user",
    });
    expect(body).not.toHaveProperty("passwordHash");
  });

  it("make-admin promove só aquele usuário, e o token já emitido passa a ver o papel novo", async () => {
    const app = buildServer();
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    const bia = await signUp(app, "bia@example.com", PASSWORD);

    await makeAdmin(getTestDb(), "ana@example.com");
    // rodar de novo não falha
    await makeAdmin(getTestDb(), "ana@example.com");

    const roleOf = async (accessToken: string) => {
      const response = await app.inject({
        method: "GET",
        url: "/users/me",
        headers: bearer(accessToken),
      });
      return response.json<{ role: string }>().role;
    };
    expect(await roleOf(ana.accessToken)).toBe("admin");
    expect(await roleOf(bia.accessToken)).toBe("user");
  });

  it("role enviado no cadastro e no PATCH é ignorado: ninguém se promove pela API", async () => {
    const app = buildServer();
    const register = await app.inject({
      method: "POST",
      url: "/auth/register",
      payload: { email: "ana@example.com", password: PASSWORD, role: "admin" },
    });
    expect(register.statusCode).toBe(201);
    const session = (await login(app, "ana@example.com", PASSWORD)).json<{
      accessToken: string;
    }>();

    const patch = await app.inject({
      method: "PATCH",
      url: "/users/me",
      headers: bearer(session.accessToken),
      payload: { name: "Ana Souza", role: "admin" },
    });

    expect(patch.statusCode).toBe(200);
    expect(patch.json()).toMatchObject({ name: "Ana Souza", role: "user" });
    const [row] = await getTestDb().select().from(users);
    expect(row.role).toBe("user");
  });

  it("PATCH do nome persiste no banco e aparece no GET seguinte", async () => {
    const app = buildServer();
    const session = await signUp(app, "ana@example.com", PASSWORD);

    const patch = await app.inject({
      method: "PATCH",
      url: "/users/me",
      headers: bearer(session.accessToken),
      payload: { name: "Ana Souza" },
    });
    const get = await app.inject({
      method: "GET",
      url: "/users/me",
      headers: bearer(session.accessToken),
    });

    expect(patch.statusCode).toBe(200);
    expect(get.json()).toMatchObject({ name: "Ana Souza" });
    const [row] = await getTestDb()
      .select()
      .from(users)
      .where(eq(users.id, session.userId));
    expect(row.name).toBe("Ana Souza");
  });

  it("PATCH do e-mail com currentPassword correta: login passa a valer só com o e-mail novo", async () => {
    const app = buildServer();
    const session = await signUp(app, "ana@example.com", PASSWORD);

    const patch = await app.inject({
      method: "PATCH",
      url: "/users/me",
      headers: bearer(session.accessToken),
      payload: { email: "ana.nova@example.com", currentPassword: PASSWORD },
    });

    expect(patch.statusCode).toBe(200);
    expect(
      (await login(app, "ana.nova@example.com", PASSWORD)).statusCode,
    ).toBe(200);
    expect((await login(app, "ana@example.com", PASSWORD)).statusCode).toBe(
      401,
    );
  });

  it("PATCH do e-mail com currentPassword errada retorna 401 e não altera o banco", async () => {
    const app = buildServer();
    const session = await signUp(app, "ana@example.com", PASSWORD);

    const patch = await app.inject({
      method: "PATCH",
      url: "/users/me",
      headers: bearer(session.accessToken),
      payload: { email: "ana.nova@example.com", currentPassword: "errada-123" },
    });

    expect(patch.statusCode).toBe(401);
    const [row] = await getTestDb()
      .select()
      .from(users)
      .where(eq(users.id, session.userId));
    expect(row.email).toBe("ana@example.com");
  });

  it("PATCH pro e-mail de outro usuário retorna 409", async () => {
    const app = buildServer();
    await signUp(app, "bia@example.com", PASSWORD);
    const session = await signUp(app, "ana@example.com", PASSWORD);

    const patch = await app.inject({
      method: "PATCH",
      url: "/users/me",
      headers: bearer(session.accessToken),
      payload: { email: "bia@example.com", currentPassword: PASSWORD },
    });

    expect(patch.statusCode).toBe(409);
  });

  it("corrida no PATCH do e-mail (checagem prévia não vê o outro usuário) retorna 409 via 23505, não 500", async () => {
    const db = getTestDb();
    // a checagem prévia nunca encontra o e-mail, então o update bate no
    // unique real de users.email
    const app = buildServer({
      usersUpdateRepository: {
        ...createUsersRepository(db),
        ...createRefreshTokensRepository(db),
        findUserByEmail: async () => undefined,
      },
    });
    await signUp(app, "bia@example.com", PASSWORD);
    const session = await signUp(app, "ana@example.com", PASSWORD);

    const patch = await app.inject({
      method: "PATCH",
      url: "/users/me",
      headers: bearer(session.accessToken),
      payload: { email: "bia@example.com", currentPassword: PASSWORD },
    });

    expect(patch.statusCode).toBe(409);
    const [ana] = await db
      .select()
      .from(users)
      .where(eq(users.id, session.userId));
    expect(ana.email).toBe("ana@example.com");
  });

  it("PATCH da senha grava hash argon2, revoga as sessões abertas e troca a senha válida no login", async () => {
    const app = buildServer();
    const session = await signUp(app, "ana@example.com", PASSWORD);

    const patch = await app.inject({
      method: "PATCH",
      url: "/users/me",
      headers: bearer(session.accessToken),
      payload: { password: "senha-nova-456", currentPassword: PASSWORD },
    });

    expect(patch.statusCode).toBe(200);
    const [row] = await getTestDb()
      .select()
      .from(users)
      .where(eq(users.id, session.userId));
    expect(row.passwordHash).toMatch(/^\$argon2/);
    expect(row.passwordHash).not.toContain("senha-nova-456");

    const refresh = await app.inject({
      method: "POST",
      url: "/auth/refresh",
      payload: { refreshToken: session.refreshToken },
    });
    expect(refresh.statusCode).toBe(401);
    expect((await login(app, "ana@example.com", PASSWORD)).statusCode).toBe(
      401,
    );
    expect(
      (await login(app, "ana@example.com", "senha-nova-456")).statusCode,
    ).toBe(200);
  });

  it("retorna 404 quando o usuário do token foi excluído do banco", async () => {
    const app = buildServer();
    const session = await signUp(app, "ana@example.com", PASSWORD);
    await getTestDb().delete(users).where(eq(users.id, session.userId));

    const response = await app.inject({
      method: "GET",
      url: "/users/me",
      headers: bearer(session.accessToken),
    });

    expect(response.statusCode).toBe(404);
  });
});
