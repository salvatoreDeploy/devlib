import { describe, expect, it, vi } from "vitest";
import type { UserRole } from "@devlib/db";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { UsersRepository } from "../repositories/users.repository";
import type { AdminUsersRepository } from "../services/admin-users.service";
import type { AuthConfig } from "../config/env";

const fakeAuthConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

const authorization = `Bearer ${signAccessToken(
  { sub: "admin-1", email: "admin@example.com" },
  fakeAuthConfig.jwtSecret,
  fakeAuthConfig.accessExpiresIn,
)}`;

const ana = {
  id: "ana",
  email: "ana@example.com",
  name: "Ana",
  avatarUrl: null,
  role: "user" as UserRole,
  createdAt: new Date("2026-12-31T00:00:00Z"),
};

function usersRepository(role: UserRole): UsersRepository {
  return {
    findUserById: vi.fn().mockResolvedValue({
      ...ana,
      id: "admin-1",
      role,
      passwordHash: "hash",
      updatedAt: ana.createdAt,
    }),
    findUserByEmail: vi.fn(),
    insertUser: vi.fn(),
    updateUser: vi.fn(),
  };
}

function buildApp({
  role = "admin" as UserRole,
  adminIds = ["admin-1"],
  found = true,
} = {}) {
  const updateRole = vi.fn(async (id: string, newRole: UserRole) =>
    found ? { ...ana, id, role: newRole } : undefined,
  );
  const adminUsersRepository: AdminUsersRepository = {
    countUsers: vi.fn(),
    listUsers: vi.fn(),
    transaction: (fn) => fn({ lockAdminIds: async () => adminIds, updateRole }),
  };
  const app = buildServer({
    usersRepository: usersRepository(role),
    adminUsersRepository,
    authConfig: fakeAuthConfig,
  });
  return { app, updateRole };
}

function patch(
  app: ReturnType<typeof buildServer>,
  id: string,
  payload: object,
  headers: Record<string, string> = { authorization },
) {
  return app.inject({
    method: "PATCH",
    url: `/admin/users/${id}/role`,
    headers,
    payload,
  });
}

describe("PATCH /admin/users/:id/role", () => {
  it("retorna 200 com o usuário e o papel novo", async () => {
    const { app } = buildApp();

    const response = await patch(app, "ana", { role: "author" });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      ...ana,
      role: "author",
      createdAt: "2026-12-31T00:00:00.000Z",
    });
  });

  it.each([{ role: "dono" }, {}])(
    "retorna 400 com o corpo %j, sem gravar",
    async (payload) => {
      const { app, updateRole } = buildApp();

      expect((await patch(app, "ana", payload)).statusCode).toBe(400);
      expect(updateRole).not.toHaveBeenCalled();
    },
  );

  it("retorna 404 quando o usuário não existe", async () => {
    const { app } = buildApp({ found: false });

    const response = await patch(app, "ninguem", { role: "author" });

    expect(response.statusCode).toBe(404);
    expect(response.json()).toHaveProperty("error");
  });

  it("retorna 409 ao rebaixar o último admin", async () => {
    const { app } = buildApp();

    const response = await patch(app, "admin-1", { role: "user" });

    expect(response.statusCode).toBe(409);
    expect(response.json()).toHaveProperty("error");
  });

  it.each(["user", "author"] as const)(
    "retorna 403 pro papel %s, sem gravar",
    async (role) => {
      const { app, updateRole } = buildApp({ role });

      const response = await patch(app, "admin-1", { role: "admin" });

      expect(response.statusCode).toBe(403);
      expect(updateRole).not.toHaveBeenCalled();
    },
  );

  it("retorna 401 quando não há token de acesso", async () => {
    const { app } = buildApp();

    const response = await patch(app, "ana", { role: "author" }, {});

    expect(response.statusCode).toBe(401);
  });
});
