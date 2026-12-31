import { asc, count, desc, eq, ilike, or } from "drizzle-orm";
import { users } from "@devlib/db";
import type { AdminUsersRepository } from "../services/admin-users.service";
import { escapeLike } from "./escape-like";
import type { DbClient } from "./users.repository";

const adminUserColumns = {
  id: users.id,
  email: users.email,
  name: users.name,
  avatarUrl: users.avatarUrl,
  role: users.role,
  createdAt: users.createdAt,
};

function matches(q: string | undefined) {
  if (!q) {
    return undefined;
  }
  const pattern = `%${escapeLike(q)}%`;
  return or(ilike(users.name, pattern), ilike(users.email, pattern));
}

export function createAdminUsersRepository(db: DbClient): AdminUsersRepository {
  return {
    async countUsers(q) {
      const [row] = await db
        .select({ total: count() })
        .from(users)
        .where(matches(q));

      return row.total;
    },

    async listUsers({ q, limit, offset }) {
      return db
        .select(adminUserColumns)
        .from(users)
        .where(matches(q))
        .orderBy(desc(users.createdAt), asc(users.id))
        .limit(limit)
        .offset(offset);
    },

    async transaction(fn) {
      return db.transaction((tx) =>
        fn({
          // ordem fixa pra duas trocas simultâneas não travarem uma à outra;
          // quem espera relê as linhas e não vê mais o admin já rebaixado
          async lockAdminIds() {
            const rows = await tx
              .select({ id: users.id })
              .from(users)
              .where(eq(users.role, "admin"))
              .orderBy(asc(users.id))
              .for("update");

            return rows.map((row) => row.id);
          },

          async updateRole(id, role) {
            const rows = await tx
              .update(users)
              .set({ role, updatedAt: new Date() })
              .where(eq(users.id, id))
              .returning(adminUserColumns);

            return rows[0];
          },
        }),
      );
    },
  };
}
