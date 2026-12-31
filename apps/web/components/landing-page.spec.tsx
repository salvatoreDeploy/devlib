import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { LandingPage } from "./landing-page";

function hrefOf(name: string) {
  return screen.getByRole("link", { name }).getAttribute("href");
}

function section(id: string) {
  const element = document.getElementById(id);
  if (!element) {
    throw new Error(`seção #${id} não encontrada`);
  }
  return element;
}

describe("LandingPage", () => {
  // jsdom não implementa scrollIntoView
  const scrollIntoView = vi.fn();
  const original = Element.prototype.scrollIntoView;

  beforeEach(() => {
    scrollIntoView.mockClear();
    Element.prototype.scrollIntoView = scrollIntoView;
    window.history.replaceState({}, "", "/");
  });

  afterEach(() => {
    Element.prototype.scrollIntoView = original;
    window.history.replaceState({}, "", "/");
  });

  it("mostra o header público e o título do hero", () => {
    render(<LandingPage />);

    expect(
      screen.getByRole("navigation", { name: "Principal" }),
    ).not.toBeNull();
    expect(
      screen.getByRole("heading", {
        level: 1,
        name: "Organize as bibliotecas que sustentam seus projetos.",
      }),
    ).not.toBeNull();
  });

  it("os botões do hero levam pro cadastro e pro login", () => {
    render(<LandingPage />);

    expect(hrefOf("Começar agora")).toBe("/register");
    expect(hrefOf("Já tenho conta")).toBe("/login");
  });

  it("todo link do nav aponta pra uma seção que existe na página", () => {
    render(<LandingPage />);

    const links = within(
      screen.getByRole("navigation", { name: "Principal" }),
    ).getAllByRole("link");

    expect(links.length).toBeGreaterThan(0);
    for (const link of links) {
      const id = link.getAttribute("href")?.split("#")[1] ?? "";
      expect(document.getElementById(id), `#${id}`).not.toBeNull();
    }
  });

  it("#bibliotecas é o painel de exemplo, identificado como exemplo, com os três status", () => {
    render(<LandingPage />);

    const panel = within(section("bibliotecas"));
    expect(panel.getByText("EXEMPLO")).not.toBeNull();
    expect(panel.getByText("drizzle-orm")).not.toBeNull();
    expect(panel.getByText("npm · 4.1.0")).not.toBeNull();
    expect(panel.getAllByText(/^atualizada$/i)).toHaveLength(2);
    expect(panel.getAllByText(/^desatualizada$/i)).toHaveLength(1);
    expect(panel.getAllByText(/^depreciada$/i)).toHaveLength(1);
  });

  it("#produto tem os três cards de features", () => {
    render(<LandingPage />);

    const titles = within(section("produto"))
      .getAllByRole("heading")
      .map((heading) => heading.textContent);

    expect(titles).toEqual([
      "Catálogo por projeto",
      "Risco de versão",
      "Decisão documentada",
    ]);
  });

  it("não promete o que o app não tem: números do hero, times, sincronização, Métricas e API", () => {
    render(<LandingPage />);

    expect(
      screen.queryByText(
        /bibliotecas mapeadas|projetos ativos|libs desatualizadas$/i,
      ),
    ).toBeNull();
    expect(screen.queryByText(/para times/i)).toBeNull();
    expect(screen.queryByText("SYNC")).toBeNull();
    expect(screen.queryByText("Métricas")).toBeNull();
    expect(screen.queryByText("API")).toBeNull();
  });

  it("rola até a seção da URL ao abrir, porque ela não existe quando o navegador carrega a página", () => {
    window.history.replaceState({}, "", "/#produto");

    render(<LandingPage />);

    expect(scrollIntoView).toHaveBeenCalledTimes(1);
    expect(scrollIntoView.mock.contexts[0]).toBe(section("produto"));
  });

  it("não rola sem âncora na URL nem com âncora desconhecida", () => {
    const { unmount } = render(<LandingPage />);
    unmount();
    window.history.replaceState({}, "", "/#nao-existe");
    render(<LandingPage />);

    expect(scrollIntoView).not.toHaveBeenCalled();
  });
});
