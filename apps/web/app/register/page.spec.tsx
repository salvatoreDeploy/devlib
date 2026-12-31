import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import RegisterPage from "./page";
import {
  EmailInUseError,
  login,
  LoginError,
  registerAccount,
  RegisterError,
} from "../../lib/api/auth";
import {
  clearTokens,
  getAccessToken,
  getRefreshToken,
} from "../../lib/auth-storage";

const pushMock = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: pushMock }),
}));

vi.mock("../../lib/api/auth", async () => {
  const actual =
    await vi.importActual<typeof import("../../lib/api/auth")>(
      "../../lib/api/auth",
    );
  return { ...actual, login: vi.fn(), registerAccount: vi.fn() };
});

function renderRegisterPage(queryClient = new QueryClient()) {
  return render(
    <QueryClientProvider client={queryClient}>
      <RegisterPage />
    </QueryClientProvider>,
  );
}

function fillAndSubmit(
  values: { email?: string; password?: string; confirmPassword?: string } = {},
) {
  const { email = "ana@example.com", password = "senha1234" } = values;
  const { confirmPassword = password } = values;

  fireEvent.change(screen.getByLabelText("E-mail"), {
    target: { value: email },
  });
  fireEvent.change(screen.getByLabelText("Senha"), {
    target: { value: password },
  });
  fireEvent.change(screen.getByLabelText("Confirmar senha"), {
    target: { value: confirmPassword },
  });
  fireEvent.click(screen.getByRole("button", { name: /criar conta/i }));
}

describe("RegisterPage", () => {
  beforeEach(() => {
    pushMock.mockClear();
    vi.mocked(login).mockReset();
    vi.mocked(registerAccount).mockReset();
    clearTokens();
  });

  it("renderiza só os campos que a API aceita, mais a confirmação de senha", () => {
    renderRegisterPage();

    expect(screen.getByRole("heading", { name: "Criar conta" })).not.toBeNull();
    expect(screen.getByLabelText("E-mail")).not.toBeNull();
    expect(screen.getByLabelText("Senha")).not.toBeNull();
    expect(screen.getByLabelText("Confirmar senha")).not.toBeNull();
    expect(
      screen.queryByLabelText(/nome|usuário|organização|função/i),
    ).toBeNull();
  });

  it("tem link para o login", () => {
    renderRegisterPage();

    expect(
      screen.getByRole("link", { name: "entrar" }).getAttribute("href"),
    ).toBe("/login");
  });

  it.each([
    ["email inválido", { email: "nao-e-email" }, "E-mail inválido"],
    [
      "senha com menos de 8 caracteres",
      { password: "1234567" },
      "A senha precisa ter ao menos 8 caracteres",
    ],
    [
      "confirmação diferente da senha",
      { confirmPassword: "outra-senha" },
      "As senhas não conferem",
    ],
  ])("mostra erro e não chama a API com %s", async (_caso, values, message) => {
    renderRegisterPage();

    fillAndSubmit(values);

    expect(await screen.findByText(message)).not.toBeNull();
    expect(registerAccount).not.toHaveBeenCalled();
  });

  it("cria a conta, entra, salva os tokens e redireciona para /projects", async () => {
    vi.mocked(registerAccount).mockResolvedValue(undefined);
    vi.mocked(login).mockResolvedValue({
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });
    renderRegisterPage();

    fillAndSubmit();

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/projects");
    });
    const credentials = { email: "ana@example.com", password: "senha1234" };
    // sem confirmPassword: ele só existe no formulário
    expect(vi.mocked(registerAccount).mock.calls[0][0]).toEqual(credentials);
    expect(vi.mocked(login).mock.calls[0][0]).toEqual(credentials);
    expect(getAccessToken()).toBe("access-token");
    expect(getRefreshToken()).toBe("refresh-token");
  });

  it("mostra o erro no campo de e-mail quando ele já está em uso, sem tentar entrar", async () => {
    vi.mocked(registerAccount).mockRejectedValue(
      new EmailInUseError("Email já está em uso: ana@example.com"),
    );
    renderRegisterPage();

    fillAndSubmit();

    expect(
      await screen.findByText("Este e-mail já está em uso"),
    ).not.toBeNull();
    expect(screen.getByLabelText("E-mail").getAttribute("aria-invalid")).toBe(
      "true",
    );
    expect(login).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("mostra a mensagem da API nos outros erros do cadastro", async () => {
    vi.mocked(registerAccount).mockRejectedValue(
      new RegisterError("Erro interno do servidor"),
    );
    renderRegisterPage();

    fillAndSubmit();

    expect(await screen.findByText("Erro interno do servidor")).not.toBeNull();
    expect(login).not.toHaveBeenCalled();
  });

  it("mostra mensagem genérica quando a API está fora do ar", async () => {
    vi.mocked(registerAccount).mockRejectedValue(
      new TypeError("Failed to fetch"),
    );
    renderRegisterPage();

    fillAndSubmit();

    expect(
      await screen.findByText(
        "Não foi possível criar a conta. Tente novamente.",
      ),
    ).not.toBeNull();
  });

  it("troca o formulário por um aviso com link para o login quando a conta é criada mas a entrada falha", async () => {
    vi.mocked(registerAccount).mockResolvedValue(undefined);
    vi.mocked(login).mockRejectedValue(
      new LoginError("Não foi possível entrar"),
    );
    renderRegisterPage();

    fillAndSubmit();

    expect(
      await screen.findByText("Conta criada. Entre com seu e-mail e senha."),
    ).not.toBeNull();
    expect(screen.queryByRole("button", { name: /criar conta/i })).toBeNull();
    expect(
      screen.getByRole("link", { name: "entrar" }).getAttribute("href"),
    ).toBe("/login");
    expect(getAccessToken()).toBeNull();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it("descarta os dados em memória da conta anterior ao entrar", async () => {
    vi.mocked(registerAccount).mockResolvedValue(undefined);
    vi.mocked(login).mockResolvedValue({
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });
    const queryClient = new QueryClient();
    queryClient.setQueryData(["currentUser"], { email: "ana@example.com" });
    renderRegisterPage(queryClient);

    fillAndSubmit({ email: "bia@example.com" });

    await waitFor(() => {
      expect(pushMock).toHaveBeenCalledWith("/projects");
    });
    expect(queryClient.getQueryData(["currentUser"])).toBeUndefined();
  });
});
