import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users, type UserRole } from "@devlib/db";
import { buildServer } from "../server";
import { createAdminUsersRepository } from "../repositories/admin-users.repository";
import {
  LastAdminError,
  updateUserRole,
} from "../services/admin-users.service";
import { getTestDb, insertUser } from "../../test/integration/test-db";
import { bearer, signUp } from "../../test/integration/http";

const PASSWORD = "senha-forte-123";

async function setRole(id: string, role: UserRole) {
  await getTestDb().update(users).set({ role }).where(eq(users.id, id));
}

async function roleOf(id: string) {
  const [row] = await getTestDb().select().from(users).where(eq(users.id, id));
  return row.role;
}

async function setup() {
  const app = buildServer();
  const admin = await signUp(app, "admin@example.com", PASSWORD);
  await setRole(admin.userId, "admin");

  const list = (query = "", accessToken = admin.accessToken) =>
    app.inject({
      method: "GET",
      url: `/admin/users${query}`,
      headers: bearer(accessToken),
    });
  const patchRole = (
    id: string,
    role: string,
    accessToken = admin.accessToken,
  ) =>
    app.inject({
      method: "PATCH",
      url: `/admin/users/${id}/role`,
      headers: bearer(accessToken),
      payload: { role },
    });

  return { app, admin, list, patchRole };
}

function emails(response: { json: () => { items: { email: string }[] } }) {
  return response.json().items.map((item) => item.email);
}

describe("/admin/users (Postgres real)", () => {
  it("quem perde o papel perde o acesso na hora, com o mesmo token", async () => {
    const { admin, list } = await setup();
    expect((await list()).statusCode).toBe(200);

    await setRole(admin.userId, "user");

    expect((await list()).statusCode).toBe(403);
  });

  it("conta excluída com token ainda válido responde 401", async () => {
    const { admin, list } = await setup();
    await getTestDb().delete(users).where(eq(users.id, admin.userId));

    expect((await list()).statusCode).toBe(401);
  });

  it("lista do mais novo pro mais antigo, em páginas de 10 sem repetir ninguém", async () => {
    const { list } = await setup();
    // mesma data pra todos: o desempate precisa ser estável entre páginas
    await getTestDb()
      .insert(users)
      .values(
        Array.from({ length: 12 }, (_, i) => ({
          email: `u${i}@example.com`,
          passwordHash: "hash",
          createdAt: new Date("2020-01-01T00:00:00Z"),
        })),
      );

    const first = await list();
    const second = await list("?page=2");

    expect(first.json()).toMatchObject({ total: 13, page: 1, pageSize: 10 });
    expect(emails(first)[0]).toBe("admin@example.com");
    const all = [...emails(first), ...emails(second)];
    expect(all).toHaveLength(13);
    expect(new Set(all).size).toBe(13);
    expect(first.body).not.toContain("passwordHash");
  });

  it("busca por nome ou e-mail, sem diferenciar maiúsculas, com % e _ como texto", async () => {
    const { list } = await setup();
    await getTestDb()
      .insert(users)
      .values([
        { email: "bia@example.com", passwordHash: "h", name: "Beatriz Lima" },
        { email: "caio_souza@example.com", passwordHash: "h" },
      ]);

    expect(emails(await list("?q=LIMA"))).toEqual(["bia@example.com"]);
    expect(emails(await list("?q=Caio"))).toEqual(["caio_souza@example.com"]);
    expect(emails(await list("?q=_"))).toEqual(["caio_souza@example.com"]);
    expect(emails(await list("?q=%25"))).toEqual([]);
  });

  it("troca o papel no banco, e a pessoa promovida já acessa com o token que tinha", async () => {
    const { app, list, patchRole } = await setup();
    const ana = await signUp(app, "ana@example.com", PASSWORD);
    expect((await list("", ana.accessToken)).statusCode).toBe(403);

    const response = await patchRole(ana.userId, "admin");

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ id: ana.userId, role: "admin" });
    expect(await roleOf(ana.userId)).toBe("admin");
    expect((await list("", ana.accessToken)).statusCode).toBe(200);
  });

  it("usuário inexistente ou id que não é UUID responde 404", async () => {
    const { patchRole } = await setup();

    const missing = "00000000-0000-0000-0000-000000000000";
    expect((await patchRole(missing, "author")).statusCode).toBe(404);
    expect((await patchRole("nao-e-uuid", "author")).statusCode).toBe(404);
  });

  it("o último admin não se rebaixa, nem com o id em maiúsculas; com outro admin, sim", async () => {
    const { admin, patchRole } = await setup();

    // o Postgres aceita UUID em maiúsculas: a proteção não pode comparar o
    // texto da URL
    for (const id of [admin.userId, admin.userId.toUpperCase()]) {
      expect((await patchRole(id, "user")).statusCode).toBe(409);
      expect(await roleOf(admin.userId)).toBe("admin");
    }

    const other = await insertUser("outra@example.com");
    await setRole(other.id, "admin");
    expect((await patchRole(admin.userId, "user")).statusCode).toBe(200);
    expect(await roleOf(admin.userId)).toBe("user");
  });

  it("dois admins se rebaixando ao mesmo tempo: só um consegue", async () => {
    const repository = createAdminUsersRepository(getTestDb());
    const a = await insertUser("a@example.com");
    const b = await insertUser("b@example.com");

    // várias rodadas porque sem a trava a corrida só aparece às vezes
    for (let round = 0; round < 10; round++) {
      await setRole(a.id, "admin");
      await setRole(b.id, "admin");

      const results = await Promise.allSettled(
        [a, b].map(({ id }) =>
          updateUserRole(repository, { userId: id, role: "user" }),
        ),
      );

      const failures = results.flatMap((result) =>
        result.status === "rejected" ? [result.reason] : [],
      );
      expect(failures).toHaveLength(1);
      expect(failures[0]).toBeInstanceOf(LastAdminError);
      expect([await roleOf(a.id), await roleOf(b.id)].sort()).toEqual([
        "admin",
        "user",
      ]);
    }
  });
});
