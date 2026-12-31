import { describe, it, expect, vi } from "vitest";
import { makeAdmin, type MakeAdminDb } from "./make-admin";
import { users } from "./schema";

function fakeDb(rows: { email: string }[]) {
  const returning = vi.fn().mockResolvedValue(rows);
  const where = vi.fn().mockReturnValue({ returning });
  const set = vi.fn().mockReturnValue({ where });
  const update = vi.fn().mockReturnValue({ set });

  return { db: { update } as unknown as MakeAdminDb, update, set, where };
}

describe("makeAdmin", () => {
  it("grava o papel admin e sempre filtra por usuário", async () => {
    const { db, update, set, where } = fakeDb([{ email: "ana@example.com" }]);

    await makeAdmin(db, "ana@example.com");

    expect(update).toHaveBeenCalledWith(users);
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ role: "admin" }),
    );
    // sem o where, o update promoveria todo mundo
    expect(where).toHaveBeenCalledTimes(1);
    expect(where.mock.calls[0][0]).toBeDefined();
  });

  it("falha com o e-mail na mensagem quando ninguém tem esse e-mail", async () => {
    const { db } = fakeDb([]);

    await expect(makeAdmin(db, "ninguem@example.com")).rejects.toThrow(
      "Nenhum usuário com o e-mail ninguem@example.com",
    );
  });

  it.each([undefined, "", "   "])(
    "falha mostrando o uso, sem tocar no banco, quando o e-mail é %j",
    async (email) => {
      const { db, update } = fakeDb([]);

      await expect(makeAdmin(db, email)).rejects.toThrow(/db:make-admin/);
      expect(update).not.toHaveBeenCalled();
    },
  );
});
