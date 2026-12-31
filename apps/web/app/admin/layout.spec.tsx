import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import AdminLayout from "./layout";
import { useRequireRole } from "../../lib/use-require-role";

vi.mock("../../lib/use-require-role", () => ({ useRequireRole: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/admin/articles" }));
vi.mock("../../components/header", () => ({
  Header: ({ sectionLabel }: { sectionLabel?: string }) => (
    <header>{sectionLabel}</header>
  ),
}));

const retry = vi.fn();

function renderLayout(status: "checking" | "allowed" | "error") {
  vi.mocked(useRequireRole).mockReturnValue({ status, retry });
  return render(
    <AdminLayout>
      <p>conteúdo do painel</p>
    </AdminLayout>,
  );
}

describe("AdminLayout", () => {
  beforeEach(() => retry.mockClear());

  it("exige author ou admin", () => {
    renderLayout("allowed");

    expect(useRequireRole).toHaveBeenCalledWith(["author", "admin"]);
  });

  it("liberado, mostra cabeçalho, abas e a tela", () => {
    renderLayout("allowed");

    expect(screen.getByText("Administração")).not.toBeNull();
    expect(screen.getByRole("link", { name: "Artigos" })).not.toBeNull();
    expect(screen.getByText("conteúdo do painel")).not.toBeNull();
  });

  it("não mostra nada enquanto confere o papel", () => {
    const { container } = renderLayout("checking");

    expect(container.textContent).toBe("");
  });

  it("se não deu pra conferir, avisa e deixa tentar de novo, sem a tela", async () => {
    renderLayout("error");

    expect(screen.queryByText("conteúdo do painel")).toBeNull();
    expect(screen.getByRole("alert").textContent).toContain(
      "Não foi possível conferir seu acesso.",
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Tentar novamente" }),
    );
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
