import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProfileMenu } from "./profile-menu";
import { clearTokens, getAccessToken, saveTokens } from "../lib/auth-storage";
import { getCurrentUser, type UserProfile } from "../lib/api/users";
import { logout } from "../lib/api/auth";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("../lib/api/users", () => ({ getCurrentUser: vi.fn() }));

vi.mock("../lib/api/auth", async () => {
  const actual =
    await vi.importActual<typeof import("../lib/api/auth")>("../lib/api/auth");
  return { ...actual, logout: vi.fn() };
});

const session = { id: "user-1", email: "ana@example.com" };

const fakeUser: UserProfile = {
  id: "user-1",
  email: "ana@example.com",
  name: "Ana Ribeiro",
  avatarUrl: null,
  role: "user",
  createdAt: "2026-09-05T00:00:00.000Z",
  updatedAt: "2026-09-05T00:00:00.000Z",
};

function renderProfileMenu() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <ProfileMenu session={session} />
    </QueryClientProvider>,
  );
}

describe("ProfileMenu", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(getCurrentUser).mockReset();
    vi.mocked(logout).mockReset();
    clearTokens();
    saveTokens({ accessToken: "access-token", refreshToken: "refresh-token" });
  });

  it("mostra só o e-mail do token no trigger enquanto o perfil completo ainda carrega", () => {
    vi.mocked(getCurrentUser).mockReturnValue(new Promise(() => {}));
    renderProfileMenu();

    expect(screen.getByText("ana@example.com")).not.toBeNull();
    expect(screen.queryByText("Ana Ribeiro")).toBeNull();
    expect(getCurrentUser).toHaveBeenCalled();
  });

  it("busca o perfil completo ao montar e mostra nome + e-mail no trigger, sem precisar abrir o menu", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(fakeUser);
    renderProfileMenu();

    expect(await screen.findByText("Ana Ribeiro")).not.toBeNull();
    expect(screen.getByText("ana@example.com")).not.toBeNull();
  });

  it("mostra as iniciais do nome completo (não a inicial do e-mail) no avatar do trigger", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(fakeUser);
    renderProfileMenu();

    expect(await screen.findByText("AR")).not.toBeNull();
  });

  it("mostra as iniciais do nome completo na identidade do dropdown ao abrir", async () => {
    const user = userEvent.setup();
    vi.mocked(getCurrentUser).mockResolvedValue(fakeUser);
    renderProfileMenu();
    await screen.findByText("Ana Ribeiro");

    await user.click(screen.getByRole("button", { name: /ana@example.com/i }));

    const matches = await screen.findAllByText("AR");
    expect(matches.length).toBeGreaterThan(0);
  });

  it("mostra a foto no trigger e na identidade do dropdown quando o usuário tem uma", async () => {
    const user = userEvent.setup();
    vi.mocked(getCurrentUser).mockResolvedValue({
      ...fakeUser,
      avatarUrl: "/uploads/avatars/ana.png",
    });
    renderProfileMenu();
    await screen.findByText("Ana Ribeiro");

    const photos = () =>
      document.querySelectorAll('img[src$="/uploads/avatars/ana.png"]');
    expect(photos()).toHaveLength(1);

    await user.click(screen.getByRole("button", { name: /ana@example.com/i }));
    await screen.findByRole("menuitem", { name: /editar perfil/i });

    expect(photos()).toHaveLength(2);
    expect(screen.queryByText("AR")).toBeNull();
  });

  it('tem o item "Editar perfil" linkando pra /profile', async () => {
    const user = userEvent.setup();
    vi.mocked(getCurrentUser).mockResolvedValue(fakeUser);
    renderProfileMenu();

    await user.click(screen.getByRole("button", { name: /ana@example.com/i }));
    const editLink = await screen.findByRole("menuitem", {
      name: /editar perfil/i,
    });

    expect(editLink.getAttribute("href")).toBe("/profile");
  });

  it.each(["author", "admin"] as const)(
    'mostra "Administração" pra %s, linkando pra /admin/articles',
    async (role) => {
      const user = userEvent.setup();
      vi.mocked(getCurrentUser).mockResolvedValue({ ...fakeUser, role });
      renderProfileMenu();
      await screen.findByText("Ana Ribeiro");

      await user.click(
        screen.getByRole("button", { name: /ana@example.com/i }),
      );

      const link = await screen.findByRole("menuitem", {
        name: "Administração",
      });
      expect(link.getAttribute("href")).toBe("/admin/articles");
    },
  );

  it('não mostra "Administração" pra quem é user', async () => {
    const user = userEvent.setup();
    vi.mocked(getCurrentUser).mockResolvedValue(fakeUser);
    renderProfileMenu();
    await screen.findByText("Ana Ribeiro");

    await user.click(screen.getByRole("button", { name: /ana@example.com/i }));
    await screen.findByRole("menuitem", { name: /editar perfil/i });

    expect(screen.queryByText("Administração")).toBeNull();
  });

  it('não mostra "Administração" enquanto o papel não chega', async () => {
    const user = userEvent.setup();
    vi.mocked(getCurrentUser).mockReturnValue(new Promise(() => {}));
    renderProfileMenu();

    await user.click(screen.getByRole("button", { name: /ana@example.com/i }));
    await screen.findByRole("menuitem", { name: /editar perfil/i });

    expect(screen.queryByText("Administração")).toBeNull();
  });

  it('ao clicar em "Sair da conta", chama logout, limpa os tokens e redireciona pra /login', async () => {
    const user = userEvent.setup();
    vi.mocked(getCurrentUser).mockResolvedValue(fakeUser);
    vi.mocked(logout).mockResolvedValue(undefined);
    renderProfileMenu();

    await user.click(screen.getByRole("button", { name: /ana@example.com/i }));
    await user.click(
      await screen.findByRole("menuitem", { name: /sair da conta/i }),
    );

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/login");
    });
    expect(logout).toHaveBeenCalledWith("refresh-token");
    expect(getAccessToken()).toBeNull();
  });

  it("limpa a sessão e redireciona mesmo se a chamada de logout falhar (melhor esforço)", async () => {
    const user = userEvent.setup();
    vi.mocked(getCurrentUser).mockResolvedValue(fakeUser);
    vi.mocked(logout).mockRejectedValue(new Error("offline"));
    renderProfileMenu();

    await user.click(screen.getByRole("button", { name: /ana@example.com/i }));
    await user.click(
      await screen.findByRole("menuitem", { name: /sair da conta/i }),
    );

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/login");
    });
    expect(getAccessToken()).toBeNull();
  });
});
