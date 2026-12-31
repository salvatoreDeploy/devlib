import { describe, expect, it, vi } from "vitest";
import {
  LastAdminError,
  listAdminUsers,
  updateUserRole,
  UserNotFoundError,
  type AdminUser,
  type AdminUsersRepository,
  type AdminUsersTransaction,
} from "./admin-users.service";

const ana: AdminUser = {
  id: "ana",
  email: "ana@example.com",
  name: "Ana",
  avatarUrl: null,
  role: "user",
  createdAt: new Date("2026-12-31T00:00:00Z"),
};

function fakeRepository({
  total = 0,
  items = [] as AdminUser[],
  adminIds = [] as string[],
  updated = undefined as AdminUser | undefined,
} = {}) {
  const tx: AdminUsersTransaction = {
    lockAdminIds: vi.fn().mockResolvedValue(adminIds),
    updateRole: vi.fn().mockResolvedValue(updated),
  };
  const repository: AdminUsersRepository = {
    countUsers: vi.fn().mockResolvedValue(total),
    listUsers: vi.fn().mockResolvedValue(items),
    transaction: vi.fn((fn) => fn(tx)) as AdminUsersRepository["transaction"],
  };
  return { repository, tx };
}

describe("listAdminUsers", () => {
  it("devolve a página pedida com o total", async () => {
    const { repository } = fakeRepository({ total: 25, items: [ana] });

    const result = await listAdminUsers(repository, { q: "ana", page: 2 });

    expect(result).toEqual({ items: [ana], total: 25, page: 2, pageSize: 10 });
    expect(repository.countUsers).toHaveBeenCalledWith("ana");
    expect(repository.listUsers).toHaveBeenCalledWith({
      q: "ana",
      limit: 10,
      offset: 10,
    });
  });

  it("além da última página responde a última", async () => {
    const { repository } = fakeRepository({ total: 25 });

    const result = await listAdminUsers(repository, { page: 99 });

    expect(result.page).toBe(3);
    expect(repository.listUsers).toHaveBeenCalledWith({
      q: undefined,
      limit: 10,
      offset: 20,
    });
  });

  it("sem nenhum resultado responde a página 1 vazia", async () => {
    const { repository } = fakeRepository();

    expect(await listAdminUsers(repository, { page: 4 })).toEqual({
      items: [],
      total: 0,
      page: 1,
      pageSize: 10,
    });
  });
});

describe("updateUserRole", () => {
  it("troca o papel e trava os admins antes de gravar", async () => {
    const updated = { ...ana, role: "author" as const };
    const { repository, tx } = fakeRepository({ adminIds: ["bia"], updated });

    const result = await updateUserRole(repository, {
      userId: "ana",
      role: "author",
    });

    expect(result).toEqual(updated);
    expect(tx.updateRole).toHaveBeenCalledWith("ana", "author");
    expect(vi.mocked(tx.lockAdminIds).mock.invocationCallOrder[0]).toBeLessThan(
      vi.mocked(tx.updateRole).mock.invocationCallOrder[0],
    );
  });

  it("falha com LastAdminError ao rebaixar o único admin", async () => {
    const { repository } = fakeRepository({ adminIds: ["ana"], updated: ana });

    await expect(
      updateUserRole(repository, { userId: "ana", role: "user" }),
    ).rejects.toThrow(LastAdminError);
  });

  it("rebaixa um admin quando existe outro", async () => {
    const { repository } = fakeRepository({
      adminIds: ["ana", "bia"],
      updated: ana,
    });

    await expect(
      updateUserRole(repository, { userId: "ana", role: "user" }),
    ).resolves.toEqual(ana);
  });

  it("manter o único admin como admin não é erro", async () => {
    const updated = { ...ana, role: "admin" as const };
    const { repository } = fakeRepository({ adminIds: ["ana"], updated });

    await expect(
      updateUserRole(repository, { userId: "ana", role: "admin" }),
    ).resolves.toEqual(updated);
  });

  it("falha com UserNotFoundError quando o usuário não existe", async () => {
    const { repository } = fakeRepository({ adminIds: ["bia"] });

    await expect(
      updateUserRole(repository, { userId: "ninguem", role: "author" }),
    ).rejects.toThrow(UserNotFoundError);
  });
});
