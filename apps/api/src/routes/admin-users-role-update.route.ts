import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { createDb, getDatabaseUrl, USER_ROLES } from "@devlib/db";
import {
  LastAdminError,
  updateUserRole,
  UserNotFoundError,
  type AdminUsersRepository,
} from "../services/admin-users.service";
import { createAdminUsersRepository } from "../repositories/admin-users.repository";
import {
  createUsersRepository,
  type UsersRepository,
} from "../repositories/users.repository";
import { createAuthenticateMiddleware } from "../middleware/authenticate";
import { createRequireRoleMiddleware } from "../middleware/require-role";
import type { AdminUsersRouteOptions } from "./admin-users-list.route";

const paramsSchema = z.object({
  id: z.string().min(1).describe("Identificador (UUID) do usuário."),
});

const bodySchema = z.object({
  role: z.enum(USER_ROLES).describe("Papel novo do usuário."),
});

const adminUserSchema = z.object({
  id: z.string().describe("Identificador (UUID) do usuário."),
  email: z.string().describe("E-mail do usuário."),
  name: z.string().nullable().describe("Nome de exibição, ou null."),
  avatarUrl: z.string().nullable().describe("URL da foto de perfil, ou null."),
  role: z.enum(USER_ROLES).describe("Papel do usuário."),
  createdAt: z.date().describe("Data/hora de criação da conta."),
});

const errorResponseSchema = z.object({
  error: z.string().describe("Mensagem de erro legível."),
});

export const adminUsersRoleUpdateRoute: FastifyPluginAsyncZod<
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

  app.patch(
    "/admin/users/:id/role",
    {
      preHandler: [
        createAuthenticateMiddleware(opts.authConfig),
        createRequireRoleMiddleware(["admin"], getUsersRepository),
      ],
      schema: {
        tags: ["Admin"],
        summary: "Troca o papel de um usuário",
        description:
          "Só para admin (403 pros outros papéis). Vale na requisição seguinte do usuário, sem novo login. Um admin pode mudar o próprio papel, mas rebaixar o último admin responde 409.",
        security: [{ bearerAuth: [] }],
        params: paramsSchema,
        body: bodySchema,
        response: {
          200: adminUserSchema.describe("Usuário com o papel novo."),
          401: errorResponseSchema.describe(
            "Token ausente ou inválido, ou conta que não existe mais.",
          ),
          403: errorResponseSchema.describe("O usuário não é admin."),
          404: errorResponseSchema.describe("Usuário não encontrado."),
          409: errorResponseSchema.describe("É o último admin."),
        },
      },
    },
    async (request, reply) => {
      try {
        const user = await updateUserRole(getAdminUsersRepository(), {
          userId: request.params.id,
          role: request.body.role,
        });
        return reply.status(200).send(user);
      } catch (error) {
        if (error instanceof UserNotFoundError) {
          return reply.status(404).send({ error: error.message });
        }
        if (error instanceof LastAdminError) {
          return reply.status(409).send({ error: error.message });
        }
        throw error;
      }
    },
  );
};
