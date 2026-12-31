import type { UserRole } from "@devlib/db";
import { UserNotFoundError } from "./users.service";

export { UserNotFoundError };

export const ADMIN_USERS_PAGE_SIZE = 10;

export type AdminUser = {
  id: string;
  email: string;
  name: string | null;
  avatarUrl: string | null;
  role: UserRole;
  createdAt: Date;
};

export type AdminUsersTransaction = {
  // trava as linhas dos admins até o fim da transação
  lockAdminIds(): Promise<string[]>;
  updateRole(id: string, role: UserRole): Promise<AdminUser | undefined>;
};

export type AdminUsersRepository = {
  countUsers(q: string | undefined): Promise<number>;
  listUsers(options: {
    q: string | undefined;
    limit: number;
    offset: number;
  }): Promise<AdminUser[]>;
  transaction<T>(fn: (tx: AdminUsersTransaction) => Promise<T>): Promise<T>;
};

export class LastAdminError extends Error {
  constructor() {
    super("Não é possível rebaixar o último admin");
    this.name = "LastAdminError";
  }
}

export async function listAdminUsers(
  repository: AdminUsersRepository,
  { q, page }: { q?: string; page: number },
) {
  const total = await repository.countUsers(q);
  // página além da última: devolve a última, como no catálogo
  const lastPage = Math.max(1, Math.ceil(total / ADMIN_USERS_PAGE_SIZE));
  const currentPage = Math.min(page, lastPage);
  const items = await repository.listUsers({
    q,
    limit: ADMIN_USERS_PAGE_SIZE,
    offset: (currentPage - 1) * ADMIN_USERS_PAGE_SIZE,
  });

  return { items, total, page: currentPage, pageSize: ADMIN_USERS_PAGE_SIZE };
}

export async function updateUserRole(
  repository: AdminUsersRepository,
  { userId, role }: { userId: string; role: UserRole },
): Promise<AdminUser> {
  return repository.transaction(async (tx) => {
    const adminIds = await tx.lockAdminIds();
    const updated = await tx.updateRole(userId, role);

    if (!updated) {
      throw new UserNotFoundError();
    }

    // compara com o id devolvido pelo banco, não com o da URL (que pode vir em
    // maiúsculas); o erro desfaz a transação e, com ela, o update
    if (
      role !== "admin" &&
      adminIds.length === 1 &&
      adminIds[0] === updated.id
    ) {
      throw new LastAdminError();
    }

    return updated;
  });
}
