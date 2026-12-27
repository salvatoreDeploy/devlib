import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LibraryStatusSummary } from "./library-status-summary";

const counts = { up_to_date: 21, outdated: 5, deprecated: 0 };

function renderSummary(
  props: Partial<React.ComponentProps<typeof LibraryStatusSummary>> = {},
) {
  const onChange = vi.fn();
  const utils = render(
    <LibraryStatusSummary
      counts={counts}
      value={null}
      onChange={onChange}
      {...props}
    />,
  );
  return { onChange, ...utils };
}

function card(name: string) {
  return screen.getByRole("button", { name }) as HTMLButtonElement;
}

describe("LibraryStatusSummary", () => {
  it("mostra a contagem de cada status, na ordem atualizadas, desatualizadas, depreciadas", () => {
    renderSummary();

    expect(
      screen
        .getAllByRole("button")
        .map((button) => button.getAttribute("aria-label")),
    ).toEqual(["Atualizadas: 21", "Desatualizadas: 5", "Depreciadas: 0"]);
  });

  it("clicar num card escolhe o status; o ativo fica marcado e clicar de novo limpa", async () => {
    const user = userEvent.setup();
    const { onChange, unmount } = renderSummary();
    expect(card("Desatualizadas: 5").getAttribute("aria-pressed")).toBe(
      "false",
    );

    await user.click(card("Desatualizadas: 5"));
    expect(onChange).toHaveBeenLastCalledWith("outdated");
    unmount();

    const active = renderSummary({ value: "outdated" });
    expect(card("Desatualizadas: 5").getAttribute("aria-pressed")).toBe("true");
    expect(card("Atualizadas: 21").getAttribute("aria-pressed")).toBe("false");

    await user.click(card("Desatualizadas: 5"));
    expect(active.onChange).toHaveBeenLastCalledWith(null);
  });

  it("card zerado fica desabilitado, a não ser que seja o filtro ativo", () => {
    const { unmount } = renderSummary();
    expect(card("Depreciadas: 0").disabled).toBe(true);
    expect(card("Atualizadas: 21").disabled).toBe(false);
    unmount();

    renderSummary({ value: "deprecated" });
    expect(card("Depreciadas: 0").disabled).toBe(false);
  });

  it("some quando nenhuma biblioteca tem status, menos com um status ativo", () => {
    const zero = { up_to_date: 0, outdated: 0, deprecated: 0 };
    const { container, unmount } = renderSummary({ counts: zero });
    expect(container.innerHTML).toBe("");
    unmount();

    renderSummary({ counts: zero, value: "outdated" });
    expect(card("Desatualizadas: 0")).not.toBeNull();
  });
});
