import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useRequireRole } from "./use-require-role";
import { clearTokens, saveTokens } from "./auth-storage";
import { getCurrentUser, type UserProfile, type UserRole } from "./api/users";

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}));

vi.mock("./api/users", () => ({ getCurrentUser: vi.fn() }));

const ROLES: UserRole[] = ["author", "admin"];

function profile(role: UserRole): UserProfile {
  return {
    id: "user-1",
    email: "ana@example.com",
    name: "Ana Ribeiro",
    avatarUrl: null,
    role,
    createdAt: "2026-09-05T00:00:00.000Z",
    updatedAt: "2026-09-05T00:00:00.000Z",
  };
}

function setup() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  return renderHook(() => useRequireRole(ROLES), { wrapper });
}

describe("useRequireRole", () => {
  beforeEach(() => {
    pushMock.mockClear();
    replaceMock.mockClear();
    vi.mocked(getCurrentUser).mockReset();
    clearTokens();
    saveTokens({ accessToken: "access-token", refreshToken: "refresh-token" });
  });

  it("sem sessão, vai pro /login e nem busca o perfil", async () => {
    clearTokens();
    const { result } = setup();

    await waitFor(() => expect(pushMock).toHaveBeenCalledWith("/login"));
    expect(result.current.status).toBe("checking");
    expect(getCurrentUser).not.toHaveBeenCalled();
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("fica em checking enquanto o papel não chega, sem redirecionar", async () => {
    vi.mocked(getCurrentUser).mockReturnValue(new Promise(() => {}));
    const { result } = setup();

    await waitFor(() => expect(getCurrentUser).toHaveBeenCalled());
    expect(result.current.status).toBe("checking");
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it.each(["author", "admin"] as const)("libera %s", async (role) => {
    vi.mocked(getCurrentUser).mockResolvedValue(profile(role));
    const { result } = setup();

    await waitFor(() => expect(result.current.status).toBe("allowed"));
    expect(replaceMock).not.toHaveBeenCalled();
  });

  it("papel fora da lista vai pra Home e nunca é liberado", async () => {
    vi.mocked(getCurrentUser).mockResolvedValue(profile("user"));
    const { result } = setup();

    await waitFor(() => expect(replaceMock).toHaveBeenCalledWith("/"));
    expect(result.current.status).toBe("checking");
  });

  it("falha ao buscar o perfil vira error, sem redirecionar, e retry tenta de novo", async () => {
    vi.mocked(getCurrentUser)
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(profile("admin"));
    const { result } = setup();

    await waitFor(() => expect(result.current.status).toBe("error"));
    expect(replaceMock).not.toHaveBeenCalled();

    act(() => result.current.retry());
    await waitFor(() => expect(result.current.status).toBe("allowed"));
  });
});
