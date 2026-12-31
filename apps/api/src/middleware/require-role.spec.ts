import Fastify from "fastify";
import { describe, expect, it, vi } from "vitest";
import type { UserRole } from "@devlib/db";
import { createAuthenticateMiddleware } from "./authenticate";
import { createRequireRoleMiddleware } from "./require-role";
import { signAccessToken } from "../services/token.service";
import type { AuthConfig } from "../config/env";
import type { UserRecord } from "../repositories/users.repository";

const fakeAuthConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

function user(role: UserRole): UserRecord {
  return {
    id: "user-1",
    email: "ana@example.com",
    passwordHash: "hash",
    name: null,
    avatarUrl: null,
    role,
    createdAt: new Date("2026-12-31T00:00:00Z"),
    updatedAt: new Date("2026-12-31T00:00:00Z"),
  };
}

function buildTestApp(
  roles: UserRole[],
  findUserById: (id: string) => Promise<UserRecord | undefined>,
) {
  const app = Fastify();
  app.get(
    "/restrita",
    {
      preHandler: [
        createAuthenticateMiddleware(fakeAuthConfig),
        createRequireRoleMiddleware(roles, () => ({ findUserById })),
      ],
    },
    async (request) => ({ user: request.user }),
  );
  return app;
}

const authorization = `Bearer ${signAccessToken(
  { sub: "user-1", email: "ana@example.com" },
  fakeAuthConfig.jwtSecret,
  fakeAuthConfig.accessExpiresIn,
)}`;

function get(app: ReturnType<typeof buildTestApp>, headers = {}) {
  return app.inject({ method: "GET", url: "/restrita", headers });
}

describe("requireRole", () => {
  it("deixa passar quem tem o papel e expõe o papel em request.user", async () => {
    const findUserById = vi.fn().mockResolvedValue(user("admin"));
    const app = buildTestApp(["admin"], findUserById);

    const response = await get(app, { authorization });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      user: { id: "user-1", email: "ana@example.com", role: "admin" },
    });
    expect(findUserById).toHaveBeenCalledWith("user-1");
  });

  it("aceita qualquer um dos papéis da lista", async () => {
    const app = buildTestApp(["author", "admin"], async () => user("author"));

    expect((await get(app, { authorization })).statusCode).toBe(200);
  });

  it.each(["user", "author"] as const)(
    "retorna 403 pro papel %s quando a rota exige admin",
    async (role) => {
      const app = buildTestApp(["admin"], async () => user(role));

      const response = await get(app, { authorization });

      expect(response.statusCode).toBe(403);
      expect(response.json()).toHaveProperty("error");
    },
  );

  it("lê o papel de novo a cada requisição, sem guardar o anterior", async () => {
    const findUserById = vi
      .fn()
      .mockResolvedValueOnce(user("admin"))
      .mockResolvedValueOnce(user("user"));
    const app = buildTestApp(["admin"], findUserById);

    expect((await get(app, { authorization })).statusCode).toBe(200);
    expect((await get(app, { authorization })).statusCode).toBe(403);
  });

  it("retorna 401 quando a conta do token não existe mais", async () => {
    const app = buildTestApp(["admin"], async () => undefined);

    const response = await get(app, { authorization });

    expect(response.statusCode).toBe(401);
    expect(response.json()).toHaveProperty("error");
  });

  it("sem token responde 401 e não consulta o banco", async () => {
    const findUserById = vi.fn();
    const app = buildTestApp(["admin"], findUserById);

    expect((await get(app)).statusCode).toBe(401);
    expect(findUserById).not.toHaveBeenCalled();
  });
});
