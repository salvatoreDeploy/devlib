import { afterEach, describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { PublicHeader } from "./public-header";
import { clearTokens, saveTokens } from "../lib/auth-storage";

function hrefOf(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

describe("PublicHeader", () => {
  afterEach(() => {
    clearTokens();
  });

  it("tem a marca com link para a landing", () => {
    render(<PublicHeader />);

    expect(
      screen.getByRole("link", { name: /devlib\.dev/ }).getAttribute("href"),
    ).toBe("/");
  });

  it("tem links para entrar e criar conta", () => {
    render(<PublicHeader />);

    expect(hrefOf("Entrar")).toBe("/login");
    expect(hrefOf("Criar conta")).toBe("/register");
  });

  it("tem no nav só as seções que existem na landing, sem Métricas nem API", () => {
    render(<PublicHeader />);

    const nav = screen.getByRole("navigation", { name: "Principal" });
    const links = within(nav)
      .getAllByRole("link")
      .map((link) => [link.textContent, link.getAttribute("href")]);

    expect(links).toEqual([
      ["Produto", "/#produto"],
      ["Bibliotecas", "/#bibliotecas"],
    ]);
  });

  it("não mostra o menu de perfil, mesmo com sessão salva", () => {
    // payload: { sub: "user-id", email: "ana@example.com" }
    const payload = btoa(
      JSON.stringify({ sub: "user-id", email: "ana@example.com" }),
    );
    saveTokens({
      accessToken: `header.${payload}.assinatura`,
      refreshToken: "refresh-token",
    });

    render(<PublicHeader />);

    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByText("ana@example.com")).toBeNull();
  });
});
