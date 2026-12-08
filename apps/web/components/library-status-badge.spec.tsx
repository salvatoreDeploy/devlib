import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { LibraryStatusBadge } from "./library-status-badge";

describe("LibraryStatusBadge", () => {
  it.each([
    ["up_to_date", "Atualizada", "bg-brand-bg"],
    ["outdated", "Desatualizada", "bg-warn-bg"],
    ["deprecated", "Depreciada", "bg-danger-bg"],
  ] as const)(
    "%s mostra o badge %s com a cor da paleta",
    (status, label, colorClass) => {
      render(<LibraryStatusBadge status={status} tooltip={null} />);

      const badge = screen.getByText(label);
      expect(badge.className).toContain(colorClass);
    },
  );

  it("sem status mostra '—' com rótulo acessível", () => {
    render(<LibraryStatusBadge status={null} tooltip={null} />);

    const empty = screen.getByText("—");
    expect(empty.getAttribute("aria-label")).toBe("Sem status");
  });

  it("com tooltip, o badge é focável e mostra o texto ao focar", async () => {
    const user = userEvent.setup();
    render(
      <LibraryStatusBadge status="outdated" tooltip="mais recente 19.1.0" />,
    );

    await user.tab();

    expect(document.activeElement?.textContent).toBe("Desatualizada");
    expect(
      (await screen.findAllByText("mais recente 19.1.0")).length,
    ).toBeGreaterThan(0);
  });

  it("sem tooltip, o badge não é focável", () => {
    render(<LibraryStatusBadge status="up_to_date" tooltip={null} />);

    expect(screen.getByText("Atualizada").getAttribute("tabindex")).toBeNull();
  });
});
