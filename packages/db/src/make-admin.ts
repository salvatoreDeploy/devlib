import path from "node:path";
import { config } from "dotenv";
import { eq } from "drizzle-orm";
import { users } from "./schema";
import { createDb, getDatabaseUrl } from "./client";

export type MakeAdminDb = ReturnType<typeof createDb>;

export async function makeAdmin(
  db: MakeAdminDb,
  emailArg: string | undefined,
): Promise<void> {
  const email = emailArg?.trim();

  if (!email) {
    throw new Error(
      "Informe o e-mail: npm run db:make-admin -w @devlib/db -- email@exemplo.com",
    );
  }

  const updated = await db
    .update(users)
    .set({ role: "admin", updatedAt: new Date() })
    .where(eq(users.email, email))
    .returning({ email: users.email });

  if (updated.length === 0) {
    throw new Error(`Nenhum usuário com o e-mail ${email}`);
  }
}

if (require.main === module) {
  config({ path: path.resolve(__dirname, "../../../.env") });

  const email = process.argv[2];

  Promise.resolve()
    .then(() => makeAdmin(createDb(getDatabaseUrl()), email))
    .then(() => {
      console.log(`${email} agora é admin.`);
      process.exit(0);
    })
    .catch((error: unknown) => {
      console.error(error instanceof Error ? error.message : error);
      process.exit(1);
    });
}
