import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { UserAvatar } from "./user-avatar";

const user = { name: "Ana Ribeiro", email: "ana@example.com" };

describe("UserAvatar", () => {
  beforeEach(() => {
    vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3333");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("mostra a foto, com a URL da API na frente, no lugar das iniciais", () => {
    render(
      <UserAvatar {...user} avatarUrl="/uploads/avatars/a.png" alt="Foto" />,
    );

    expect(screen.getByRole("img", { name: "Foto" }).getAttribute("src")).toBe(
      "http://localhost:3333/uploads/avatars/a.png",
    );
    expect(screen.queryByText("AR")).toBeNull();
  });

  it.each([null, undefined])(
    "mostra as iniciais quando avatarUrl é %s",
    (avatarUrl) => {
      const { container } = render(
        <UserAvatar {...user} avatarUrl={avatarUrl} />,
      );

      expect(screen.getByText("AR")).not.toBeNull();
      expect(container.querySelector("img")).toBeNull();
    },
  );

  it("sem nome, mostra a inicial do e-mail", () => {
    render(<UserAvatar email="ana@example.com" />);

    expect(screen.getByText("A")).not.toBeNull();
  });

  it("volta pras iniciais quando a foto não carrega", () => {
    const { container } = render(
      <UserAvatar {...user} avatarUrl="/uploads/avatars/apagada.png" />,
    );

    fireEvent.error(container.querySelector("img")!);

    expect(screen.getByText("AR")).not.toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("tenta de novo quando a foto muda depois de uma falha", () => {
    const { container, rerender } = render(
      <UserAvatar {...user} avatarUrl="/uploads/avatars/apagada.png" />,
    );
    fireEvent.error(container.querySelector("img")!);

    rerender(<UserAvatar {...user} avatarUrl="/uploads/avatars/nova.png" />);

    expect(container.querySelector("img")?.getAttribute("src")).toBe(
      "http://localhost:3333/uploads/avatars/nova.png",
    );
  });

  it("sem alt, a foto é decorativa (o nome já está escrito ao lado)", () => {
    const { container } = render(
      <UserAvatar {...user} avatarUrl="/uploads/avatars/a.png" />,
    );

    expect(container.querySelector("img")?.getAttribute("alt")).toBe("");
  });
});
