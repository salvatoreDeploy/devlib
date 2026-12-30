import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  EmailInUseError,
  login,
  LoginError,
  logout,
  LogoutError,
  refreshSession,
  RefreshSessionError,
  registerAccount,
  RegisterError,
} from "./auth";

describe("login", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3333");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("retorna os tokens quando a API responde 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          accessToken: "access-token",
          refreshToken: "refresh-token",
        }),
      }),
    );

    const result = await login({
      email: "ana@example.com",
      password: "senha1234",
    });

    expect(result).toEqual({
      accessToken: "access-token",
      refreshToken: "refresh-token",
    });
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3333/auth/login",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({
          email: "ana@example.com",
          password: "senha1234",
        }),
      }),
    );
  });

  it("lança LoginError com a mensagem da API quando a resposta não é ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Credenciais inválidas" }),
      }),
    );

    await expect(
      login({ email: "ana@example.com", password: "senha-errada" }),
    ).rejects.toThrow(LoginError);
    await expect(
      login({ email: "ana@example.com", password: "senha-errada" }),
    ).rejects.toThrow("Credenciais inválidas");
  });
});

describe("refreshSession", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3333");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("envia o refreshToken e retorna o par de tokens novo quando a API responde 200", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          accessToken: "new-access-token",
          refreshToken: "new-refresh-token",
        }),
      }),
    );

    const result = await refreshSession("refresh-token");

    expect(result).toEqual({
      accessToken: "new-access-token",
      refreshToken: "new-refresh-token",
    });
    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3333/auth/refresh",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({ refreshToken: "refresh-token" }),
      }),
    );
  });

  it("lança RefreshSessionError com a mensagem da API quando o refresh token é inválido", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Refresh token inválido ou expirado" }),
      }),
    );

    await expect(refreshSession("refresh-token-revogado")).rejects.toThrow(
      RefreshSessionError,
    );
    await expect(refreshSession("refresh-token-revogado")).rejects.toThrow(
      "Refresh token inválido ou expirado",
    );
  });
});

describe("logout", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3333");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("envia o refreshToken e não lança quando a API responde 204", async () => {
    const jsonSpy = vi.fn();
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({ ok: true, status: 204, json: jsonSpy }),
    );

    await expect(logout("refresh-token")).resolves.toBeUndefined();

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3333/auth/logout",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify({ refreshToken: "refresh-token" }),
      }),
    );
    expect(jsonSpy).not.toHaveBeenCalled();
  });

  it("lança LogoutError com a mensagem da API quando a resposta não é ok", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        json: async () => ({ error: "Não foi possível encerrar a sessão" }),
      }),
    );

    await expect(logout("refresh-token")).rejects.toThrow(LogoutError);
    await expect(logout("refresh-token")).rejects.toThrow(
      "Não foi possível encerrar a sessão",
    );
  });
});

describe("registerAccount", () => {
  const input = { email: "ana@example.com", password: "senha1234" };

  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3333");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("envia email e senha e não lança quando a API responde 201", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        status: 201,
        json: async () => ({
          id: "user-id",
          email: input.email,
          createdAt: "2026-12-30T00:00:00.000Z",
        }),
      }),
    );

    await expect(registerAccount(input)).resolves.toBeUndefined();

    expect(fetch).toHaveBeenCalledWith(
      "http://localhost:3333/auth/register",
      expect.objectContaining({
        method: "POST",
        headers: expect.objectContaining({
          "Content-Type": "application/json",
        }),
        body: JSON.stringify(input),
      }),
    );
  });

  it("lança EmailInUseError quando a API responde 409", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 409,
        json: async () => ({ error: "Email já está em uso: ana@example.com" }),
      }),
    );

    await expect(registerAccount(input)).rejects.toThrow(EmailInUseError);
  });

  it("lança RegisterError com a mensagem da API nos outros erros", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 500,
        json: async () => ({ error: "Erro interno do servidor" }),
      }),
    );

    const error = await registerAccount(input).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(RegisterError);
    expect(error).not.toBeInstanceOf(EmailInUseError);
    expect((error as Error).message).toBe("Erro interno do servidor");
  });
});
