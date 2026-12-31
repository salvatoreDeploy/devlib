import { describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminArticlesToolbar } from "./admin-articles-toolbar";
import {
  DEFAULT_ADMIN_ARTICLES_FILTERS,
  type AdminArticlesFilters,
} from "../lib/admin-articles-filters";

function renderToolbar(filters: Partial<AdminArticlesFilters> = {}) {
  const onChange = vi.fn();
  const onClear = vi.fn();
  render(
    <AdminArticlesToolbar
      filters={{ ...DEFAULT_ADMIN_ARTICLES_FILTERS, ...filters }}
      onChange={onChange}
      onClear={onClear}
    />,
  );
  return { onChange, onClear };
}

describe("AdminArticlesToolbar", () => {
  it("repassa a busca por título", async () => {
    const { onChange } = renderToolbar();

    await userEvent.type(
      screen.getByRole("searchbox", { name: "Buscar por título" }),
      "orm",
    );

    await waitFor(() => expect(onChange).toHaveBeenCalledWith({ q: "orm" }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("filtra por rascunhos e volta pra todos", async () => {
    const user = userEvent.setup();
    const { onChange } = renderToolbar({ status: "published" });

    await user.click(screen.getByRole("button", { name: "Status: Publicado" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Rascunho" }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ status: "draft" });

    await user.click(screen.getByRole("button", { name: "Status: Publicado" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Todos os status" }),
    );
    expect(onChange).toHaveBeenLastCalledWith({ status: null });
  });

  it('"Limpar filtros" só aparece com filtro ativo', async () => {
    renderToolbar();
    expect(screen.queryByRole("button", { name: "Limpar filtros" })).toBeNull();

    const { onClear } = renderToolbar({ q: "orm" });
    await userEvent.click(
      screen.getByRole("button", { name: "Limpar filtros" }),
    );
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
