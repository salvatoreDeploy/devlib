import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { usePathname } from "next/navigation";
import { AdminTabs } from "./admin-tabs";

vi.mock("next/navigation", () => ({ usePathname: vi.fn() }));

describe("AdminTabs", () => {
  it("a aba Artigos aponta pra lista e fica ativa nela", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/articles");
    render(<AdminTabs />);

    const tab = screen.getByRole("link", { name: "Artigos" });
    expect(tab.getAttribute("href")).toBe("/admin/articles");
    expect(tab.getAttribute("aria-current")).toBe("page");
  });

  it("não fica ativa fora da área de artigos", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/articles-antigos");
    render(<AdminTabs />);

    expect(
      screen
        .getByRole("link", { name: "Artigos" })
        .getAttribute("aria-current"),
    ).toBeNull();
  });

  it("não mostra a aba Usuários enquanto a tela não existe", () => {
    vi.mocked(usePathname).mockReturnValue("/admin/articles");
    render(<AdminTabs />);

    expect(screen.queryByText("Usuários")).toBeNull();
  });
});
