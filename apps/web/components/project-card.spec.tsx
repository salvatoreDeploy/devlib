import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  render as renderUi,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import type { ReactElement } from "react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ProjectCard } from "./project-card";
import { getCurrentUser } from "../lib/api/users";

vi.mock("../lib/api/users", () => ({ getCurrentUser: vi.fn() }));

const project = {
  id: "project-1",
  userId: "user-1",
  name: "DevLib",
  description: "Catálogo pessoal",
  createdAt: "2026-09-02T00:00:00.000Z",
  updatedAt: "2026-09-02T00:00:00.000Z",
  librariesCount: 3,
  libraryNames: ["drizzle-orm", "fastify", "zod"],
};

const currentUser = {
  id: "user-1",
  email: "ana@example.com",
  name: "Ana Ribeiro",
  avatarUrl: null,
  role: "user" as const,
  createdAt: "2026-09-05T00:00:00.000Z",
  updatedAt: "2026-09-05T00:00:00.000Z",
};

function render(ui: ReactElement) {
  return renderUi(
    <QueryClientProvider client={new QueryClient()}>{ui}</QueryClientProvider>,
  );
}

describe("ProjectCard", () => {
  beforeEach(() => {
    vi.mocked(getCurrentUser).mockReset();
    vi.mocked(getCurrentUser).mockReturnValue(new Promise(() => {}));
  });

  it("renderiza o nome como link para a tela de detalhe do projeto", () => {
    render(<ProjectCard project={project} onDelete={vi.fn()} />);

    const link = screen.getByRole("link", { name: "DevLib" });
    expect(link.getAttribute("href")).toBe("/projects/project-1");
  });

  it("renderiza a descrição e a meta com contagem e nomes das bibliotecas", () => {
    render(<ProjectCard project={project} onDelete={vi.fn()} />);

    expect(screen.getByText("Catálogo pessoal")).not.toBeNull();
    expect(
      screen.getByText("3 bibliotecas · drizzle-orm · fastify · zod"),
    ).not.toBeNull();
  });

  it("mostra '1 biblioteca' no singular quando librariesCount é 1", () => {
    render(
      <ProjectCard
        project={{ ...project, librariesCount: 1, libraryNames: ["zod"] }}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("1 biblioteca · zod")).not.toBeNull();
  });

  it("mostra '0 bibliotecas' sem nomes quando o projeto não tem nenhuma associada", () => {
    render(
      <ProjectCard
        project={{ ...project, librariesCount: 0, libraryNames: [] }}
        onDelete={vi.fn()}
      />,
    );

    expect(screen.getByText("0 bibliotecas")).not.toBeNull();
  });

  it("mostra no máximo 3 nomes, mesmo quando o projeto tem mais bibliotecas", () => {
    render(
      <ProjectCard
        project={{
          ...project,
          librariesCount: 5,
          libraryNames: [
            "drizzle-orm",
            "fastify",
            "zod",
            "vitest",
            "typescript",
          ],
        }}
        onDelete={vi.fn()}
      />,
    );

    expect(
      screen.getByText("5 bibliotecas · drizzle-orm · fastify · zod"),
    ).not.toBeNull();
  });

  it("abre o menu '···' com Editar e Excluir — Editar não leva mais pra /projects/[id]/edit", async () => {
    const user = userEvent.setup();
    render(<ProjectCard project={project} onDelete={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "···" }));

    const edit = await screen.findByRole("menuitem", { name: /editar/i });
    expect(edit.getAttribute("href")).toBeNull();
    expect(edit.querySelector("a")).toBeNull();
    expect(screen.getByRole("menuitem", { name: /excluir/i })).not.toBeNull();
  });

  describe("Editar", () => {
    it("abre o drawer 'Editar projeto' com o projeto pré-preenchido", async () => {
      const user = userEvent.setup();
      render(<ProjectCard project={project} onDelete={vi.fn()} />);

      await user.click(screen.getByRole("button", { name: "···" }));
      await user.click(
        await screen.findByRole("menuitem", { name: /editar/i }),
      );

      expect(
        await screen.findByRole("heading", { name: "Editar projeto" }),
      ).not.toBeNull();
      expect(
        (screen.getByLabelText(/nome do projeto/i) as HTMLInputElement).value,
      ).toBe("DevLib");
    });

    it("depois de cancelar a edição, o menu '···' volta a ser clicável", async () => {
      const user = userEvent.setup();
      render(<ProjectCard project={project} onDelete={vi.fn()} />);

      await user.click(screen.getByRole("button", { name: "···" }));
      await user.click(
        await screen.findByRole("menuitem", { name: /editar/i }),
      );
      await user.click(
        await screen.findByRole("button", { name: /cancelar/i }),
      );
      await user.click(screen.getByRole("button", { name: "···" }));

      expect(
        await screen.findByRole("menuitem", { name: /excluir/i }),
      ).not.toBeNull();
    });
  });

  it("pede confirmação antes de excluir e só chama onDelete ao confirmar", async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(<ProjectCard project={project} onDelete={onDelete} />);

    await user.click(screen.getByRole("button", { name: "···" }));
    await user.click(screen.getByRole("menuitem", { name: /excluir/i }));

    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText(/DevLib/)).not.toBeNull();
    expect(onDelete).not.toHaveBeenCalled();

    await user.click(
      within(dialog).getByRole("button", { name: /^excluir$/i }),
    );

    expect(onDelete).toHaveBeenCalledWith("project-1");
  });

  it("não chama onDelete quando a exclusão é cancelada", async () => {
    const onDelete = vi.fn();
    const user = userEvent.setup();
    render(<ProjectCard project={project} onDelete={onDelete} />);

    await user.click(screen.getByRole("button", { name: "···" }));
    await user.click(screen.getByRole("menuitem", { name: /excluir/i }));

    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: /cancelar/i }));

    expect(onDelete).not.toHaveBeenCalled();
  });

  it("depois de cancelar a exclusão, o menu '···' volta a ser clicável", async () => {
    const user = userEvent.setup();
    render(<ProjectCard project={project} onDelete={vi.fn()} />);

    await user.click(screen.getByRole("button", { name: "···" }));
    await user.click(screen.getByRole("menuitem", { name: /excluir/i }));
    const dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: /cancelar/i }));

    await user.click(await screen.findByRole("button", { name: "···" }));
    expect(
      await screen.findByRole("menuitem", { name: /excluir/i }),
    ).not.toBeNull();
  });

  it("mostra 'excluindo...' e desabilita a confirmação quando isDeleting é true", async () => {
    const user = userEvent.setup();
    render(<ProjectCard project={project} onDelete={vi.fn()} isDeleting />);

    await user.click(screen.getByRole("button", { name: "···" }));
    await user.click(screen.getByRole("menuitem", { name: /excluir/i }));

    const dialog = await screen.findByRole("alertdialog");
    const confirmButton = within(dialog).getByRole("button", {
      name: /excluindo/i,
    });
    expect((confirmButton as HTMLButtonElement).disabled).toBe(true);
  });

  describe("foto de quem fez a atividade", () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it("mostra a foto do usuário no rodapé", async () => {
      vi.stubEnv("NEXT_PUBLIC_API_URL", "http://localhost:3333");
      vi.mocked(getCurrentUser).mockResolvedValue({
        ...currentUser,
        avatarUrl: "/uploads/avatars/ana.png",
      });
      const { container } = render(
        <ProjectCard project={project} onDelete={vi.fn()} />,
      );

      await waitFor(() => {
        expect(container.querySelector("img")?.getAttribute("src")).toBe(
          "http://localhost:3333/uploads/avatars/ana.png",
        );
      });
    });

    it("mostra as iniciais quando o usuário não tem foto", async () => {
      vi.mocked(getCurrentUser).mockResolvedValue(currentUser);
      render(<ProjectCard project={project} onDelete={vi.fn()} />);

      expect(await screen.findByText("AR")).not.toBeNull();
    });

    it("mostra o rodapé sem foto nem iniciais enquanto o perfil carrega", () => {
      const { container } = render(
        <ProjectCard project={project} onDelete={vi.fn()} />,
      );

      expect(screen.getByText("você")).not.toBeNull();
      expect(container.querySelector("img")).toBeNull();
      expect(screen.queryByText("AR")).toBeNull();
    });
  });

  describe("footer de atividade", () => {
    beforeEach(() => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date("2026-09-20T12:00:00.000Z"));
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it("mostra 'você criou o projeto' quando createdAt e updatedAt são iguais", () => {
      render(
        <ProjectCard
          project={{
            ...project,
            createdAt: "2026-09-17T12:00:00.000Z",
            updatedAt: "2026-09-17T12:00:00.000Z",
          }}
          onDelete={vi.fn()}
        />,
      );

      expect(screen.getByText("você")).not.toBeNull();
      expect(screen.getByText(/criou o projeto/)).not.toBeNull();
      expect(screen.getByText("3 dias atrás")).not.toBeNull();
    });

    it("mostra 'você atualizou o projeto' quando updatedAt é diferente de createdAt", () => {
      render(
        <ProjectCard
          project={{
            ...project,
            createdAt: "2026-08-01T12:00:00.000Z",
            updatedAt: "2026-09-13T12:00:00.000Z",
          }}
          onDelete={vi.fn()}
        />,
      );

      expect(screen.getByText(/atualizou o projeto/)).not.toBeNull();
      expect(screen.getByText("1 semana atrás")).not.toBeNull();
    });
  });
});
