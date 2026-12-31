import type { FastifyReply, FastifyRequest } from "fastify";
import type { UserRole } from "@devlib/db";
import type { UsersRepository } from "../repositories/users.repository";

/**
 * Usar depois de createAuthenticateMiddleware no mesmo preHandler. O papel é
 * lido do banco a cada requisição (não vai no JWT), pra que perder o papel
 * tire o acesso na hora.
 */
export function createRequireRoleMiddleware(
  roles: readonly UserRole[],
  getUsersRepository: () => Pick<UsersRepository, "findUserById">,
) {
  return async function requireRole(
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    const user = await getUsersRepository().findUserById(request.user.id);

    if (!user) {
      return reply.status(401).send({ error: "Usuário do token não existe" });
    }

    if (!roles.includes(user.role)) {
      return reply
        .status(403)
        .send({ error: "Você não tem permissão pra acessar este recurso" });
    }

    request.user.role = user.role;
  };
}
