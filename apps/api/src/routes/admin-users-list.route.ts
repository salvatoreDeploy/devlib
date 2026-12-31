import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createDb, getDatabaseUrl, USER_ROLES } from "@devlib/db";
import {
  listAdminUsers,
  type AdminUsersRepository,
} from "../services/admin-users.service";
import { createAdminUsersRepository } from "../repositories/admin-users.repository";
import {
  createUsersRepository,
  type UsersRepository,
} from "../repositories/users.repository";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import { createRequireRoleMiddleware } from "../middleware/require-role";
import type { AuthConfig } from "../config/env";

const listQuerySchema = z.object({
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .describe(
      "Trecho do nome ou do e-mail (sem diferenciar maiúsculas). Vazio ou só espaços é ignorado.",
    ),
  page: z.coerce
    .number()
    .int()
    .min(1)
    .default(1)
    .describe(
      "Página (1-based, 10 itens por página). Além da última, responde a última.",
    ),
});

const adminUserSchema = z.object({
  id: z.string().describe("Identificador (UUID) do usuário."),
  email: z.string().describe("E-mail do usuário."),
  name: z.string().nullable().describe("Nome de exibição, ou null."),
  avatarUrl: z.string().nullable().describe("URL da foto de perfil, ou null."),
  role: z.enum(USER_ROLES).describe("Papel do usuário."),
  createdAt: z.date().describe("Data/hora de criação da conta."),
});

const listResponseSchema = z.object({
  items: z
    .array(adminUserSchema)
    .describe("Usuários da página, do mais novo pro mais antigo."),
  total: z.number().int().describe("Total de usuários com a busca aplicada."),
  page: z.number().int().describe("Página devolvida."),
  pageSize: z.number().int().describe("Itens por página."),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export type AdminUsersRouteOptions = {
  adminUsersRepository?: AdminUsersRepository;
  usersRepository?: UsersRepository;
  authConfig?: AuthConfig;
};

export const adminUsersListRoute: FastifyPluginAsyncZod<
  AdminUsersRouteOptions
> = async (app, opts) => {
  let adminUsersRepository = opts.adminUsersRepository;
  let usersRepository = opts.usersRepository;

  function getAdminUsersRepository(): AdminUsersRepository {
    adminUsersRepository ??= createAdminUsersRepository(
      createDb(getDatabaseUrl()),
    );
    return adminUsersRepository;
  }

  function getUsersRepository(): UsersRepository {
    usersRepository ??= createUsersRepository(createDb(getDatabaseUrl()));
    return usersRepository;
  }

  app.get(
    "/admin/users",
    {
      preHandler: [
        createAuthenticateMiddleware(opts.authConfig),
        createRequireRoleMiddleware(["admin"], getUsersRepository),
      ],
      schema: {
        tags: ["Admin"],
        summary: "Lista os usuários",
        description:
          "Só para admin (403 pros outros papéis). Paginada, com busca por nome ou e-mail.",
        security: [{ bearerAuth: [] }],
        querystring: listQuerySchema,
        response: {
          200: listResponseSchema.describe("Página de usuários."),
          401: errorResponseSchema.describe(
            "Token ausente ou inválido, ou conta que não existe mais.",
          ),
          403: errorResponseSchema.describe("O usuário não é admin."),
        },
      },
    },
    async (request, reply) => {
      const result = await listAdminUsers(
        getAdminUsersRepository(),
        request.query,
      );
      return reply.status(200).send(result);
    },
  );
};
