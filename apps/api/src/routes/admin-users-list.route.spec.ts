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

function buildApp(role: UserRole = "admin") {
  const adminUsersRepository: AdminUsersRepository = {
    countUsers: vi.fn().mockResolvedValue(1),
    // passwordHash de propósito: a resposta não pode deixar passar
    listUsers: vi.fn().mockResolvedValue([{ ...ana, passwordHash: "hash" }]),
    transaction: vi.fn(),
  };
  const app = buildServer({
    usersRepository: usersRepository(role),
    adminUsersRepository,
    authConfig: fakeAuthConfig,
  });
  return { app, adminUsersRepository };
}

function list(
  app: ReturnType<typeof buildServer>,
  query = "",
  headers: Record<string, string> = { authorization },
) {
  return app.inject({ method: "GET", url: `/admin/users${query}`, headers });
}

describe("GET /admin/users", () => {
  it("retorna 200 com a página de usuários, sem passwordHash", async () => {
    const { app } = buildApp();

    const response = await list(app);

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      items: [{ ...ana, createdAt: "2026-12-31T00:00:00.000Z" }],
      total: 1,
      page: 1,
      pageSize: 10,
    });
  });

  it("repassa a busca sem espaços nas pontas; busca vazia é ignorada", async () => {
    const { app, adminUsersRepository } = buildApp();

    await list(app, "?q=%20ana%20");
    await list(app, "?q=%20");

    const queries = vi
      .mocked(adminUsersRepository.countUsers)
      .mock.calls.map(([q]) => q || undefined);
    expect(queries).toEqual(["ana", undefined]);
  });

  it.each(["?page=0", "?page=abc", `?q=${"a".repeat(101)}`])(
    "retorna 400 com %s",
    async (query) => {
      const { app } = buildApp();

      expect((await list(app, query)).statusCode).toBe(400);
    },
  );

  it.each(["user", "author"] as const)(
    "retorna 403 pro papel %s, sem listar nada",
    async (role) => {
      const { app, adminUsersRepository } = buildApp(role);

      expect((await list(app)).statusCode).toBe(403);
      expect(adminUsersRepository.listUsers).not.toHaveBeenCalled();
    },
  );

  it("retorna 401 quando não há token de acesso", async () => {
    const { app } = buildApp();

    expect((await list(app, "", {})).statusCode).toBe(401);
  });
});
