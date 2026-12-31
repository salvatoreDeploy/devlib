import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LibraryDetailDrawer } from "./library-detail-drawer";
import {
  getLibrary,
  GetLibraryError,
  getLibraryProjects,
  GetLibraryProjectsError,
  updateLibrary,
  type LibraryPackage,
} from "../lib/api/libraries";
import { getCategories } from "../lib/api/categories";
import { listLibraryTags } from "../lib/api/tags";
import { getLibrarySnippets } from "../lib/api/snippets";
import {
  associateLibraryToProject,
  AssociateLibraryToProjectError,
  listProjects,
  removeLibraryFromProject,
  RemoveLibraryFromProjectError,
} from "../lib/api/projects";
import { isInScrollArea } from "../test/sheet-layout";

vi.mock("../lib/api/libraries", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/libraries")>(
    "../lib/api/libraries",
  );
  return {
    ...actual,
    getLibrary: vi.fn(),
    getLibraryProjects: vi.fn(),
    updateLibrary: vi.fn(),
  };
});

vi.mock("../lib/api/categories", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/categories")>(
    "../lib/api/categories",
  );
  return { ...actual, getCategories: vi.fn() };
});

vi.mock("../lib/api/tags", async () => {
  const actual =
    await vi.importActual<typeof import("../lib/api/tags")>("../lib/api/tags");
  return { ...actual, listLibraryTags: vi.fn() };
});

vi.mock("../lib/api/snippets", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/snippets")>(
    "../lib/api/snippets",
  );
  return { ...actual, getLibrarySnippets: vi.fn() };
});

vi.mock("../lib/api/projects", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/projects")>(
    "../lib/api/projects",
  );
  return {
    ...actual,
    listProjects: vi.fn(),
    associateLibraryToProject: vi.fn(),
    removeLibraryFromProject: vi.fn(),
  };
});

const library = {
  id: "library-1",
  name: "drizzle-orm",
  categoryId: "category-1",
  notes: "ORM leve, migrations explícitas",
  createdAt: "2026-09-03T00:00:00.000Z",
  updatedAt: "2026-09-03T00:00:00.000Z",
  package: null,
  companionPackages: [],
};

const category = {
  id: "category-1",
  projectId: null,
  name: "ORM",
  createdAt: "2026-09-03T00:00:00.000Z",
};

function renderDrawer(libraryId: string | null = "library-1") {
  const queryClient = new QueryClient();
  const onOpenChange = vi.fn();
  return {
    onOpenChange,
    ...render(
      <QueryClientProvider client={queryClient}>
        <LibraryDetailDrawer
          libraryId={libraryId}
          onOpenChange={onOpenChange}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("LibraryDetailDrawer", () => {
  beforeEach(() => {
    vi.mocked(getLibrary).mockReset();
    vi.mocked(getLibraryProjects).mockReset();
    vi.mocked(getCategories).mockReset();
    vi.mocked(getCategories).mockResolvedValue([category]);
    vi.mocked(listLibraryTags).mockReset();
    vi.mocked(listLibraryTags).mockResolvedValue([]);
    vi.mocked(listProjects).mockReset();
    vi.mocked(listProjects).mockResolvedValue([]);
    vi.mocked(associateLibraryToProject).mockReset();
    vi.mocked(removeLibraryFromProject).mockReset();
    vi.mocked(updateLibrary).mockReset();
    vi.mocked(getLibrarySnippets).mockReset();
    vi.mocked(getLibrarySnippets).mockResolvedValue([]);
  });

  it("não renderiza o conteúdo quando libraryId é null", () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    renderDrawer(null);

    expect(screen.queryByText("drizzle-orm")).toBeNull();
    expect(getLibrary).not.toHaveBeenCalled();
  });

  it("mostra o nome, a categoria e as notas da biblioteca quando carregada", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    await waitFor(() => {
      expect(screen.getAllByText("drizzle-orm").length).toBeGreaterThan(0);
    });
    expect(screen.getByText("ORM")).not.toBeNull();
    expect(screen.getByText("ORM leve, migrations explícitas")).not.toBeNull();
  });

  it("mostra o bloco 'Pacote npm' com o vínculo da biblioteca", async () => {
    vi.mocked(getLibrary).mockResolvedValue({
      ...library,
      package: {
        ecosystem: "npm",
        name: "drizzle-orm",
        latestVersion: "0.45.2",
        deprecated: null,
        description: null,
        license: "Apache-2.0",
        homepageUrl: null,
        repositoryUrl: null,
        checkedAt: null,
        peerDependencies: null,
      },
    });
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    expect(await screen.findByText("Pacote npm")).not.toBeNull();
    expect(screen.getByText("0.45.2")).not.toBeNull();
    expect(
      screen.getByRole("button", { name: /verificar agora/i }),
    ).not.toBeNull();
  });

  it("sem vínculo, o bloco 'Pacote npm' oferece 'Vincular ao npm'", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    expect(
      await screen.findByRole("button", { name: /vincular ao npm/i }),
    ).not.toBeNull();
  });

  describe("snippets de instalação e configuração", () => {
    const linkedPackage: LibraryPackage = {
      ecosystem: "npm",
      name: "drizzle-orm",
      latestVersion: "0.45.2",
      deprecated: null,
      description: null,
      license: null,
      homepageUrl: null,
      repositoryUrl: null,
      checkedAt: null,
      peerDependencies: null,
    };
    const snippet =
      'import { drizzle } from "drizzle-orm/node-postgres";\n\nexport const db = drizzle(process.env.DATABASE_URL);';

    it("com vínculo npm, mostra 'Instalação' com o comando do pacote vinculado (não do nome da biblioteca)", async () => {
      vi.mocked(getLibrary).mockResolvedValue({
        ...library,
        name: "Drizzle",
        package: linkedPackage,
      });
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      expect(await screen.findByText("Instalação")).not.toBeNull();
      expect(screen.getByText("npm i drizzle-orm")).not.toBeNull();
    });

    it("com vínculo PyPI, 'Instalação' mostra e copia o pip install", async () => {
      const user = userEvent.setup();
      vi.mocked(getLibrary).mockResolvedValue({
        ...library,
        name: "Django",
        package: { ...linkedPackage, ecosystem: "pypi", name: "django" },
      });
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      expect(await screen.findByText("pip install django")).not.toBeNull();
      expect(screen.queryByText(/npm i/)).toBeNull();
      await user.click(
        screen.getByRole("button", { name: "Copiar comando de instalação" }),
      );
      expect(await navigator.clipboard.readText()).toBe("pip install django");
    });

    it("copiar a instalação grava o comando na área de transferência", async () => {
      const user = userEvent.setup();
      vi.mocked(getLibrary).mockResolvedValue({
        ...library,
        package: linkedPackage,
      });
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      await user.click(
        await screen.findByRole("button", {
          name: "Copiar comando de instalação",
        }),
      );

      expect(await navigator.clipboard.readText()).toBe("npm i drizzle-orm");
    });

    it("com complementares, junta os de produção no npm i e os dev numa segunda linha npm i -D", async () => {
      vi.mocked(getLibrary).mockResolvedValue({
        ...library,
        package: linkedPackage,
        companionPackages: [
          { packageName: "pg", dev: false },
          { packageName: "drizzle-kit", dev: true },
        ],
      });
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      expect(await screen.findByText("npm i drizzle-orm pg")).not.toBeNull();
      expect(screen.getByText("npm i -D drizzle-kit")).not.toBeNull();
      expect(
        screen.getByRole("button", { name: "Copiar comando de instalação" }),
      ).not.toBeNull();
      expect(
        screen.getByRole("button", {
          name: "Copiar comando de instalação (dev)",
        }),
      ).not.toBeNull();
    });

    it("copiar a linha dev grava só o npm i -D", async () => {
      const user = userEvent.setup();
      vi.mocked(getLibrary).mockResolvedValue({
        ...library,
        package: linkedPackage,
        companionPackages: [{ packageName: "drizzle-kit", dev: true }],
      });
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      await user.click(
        await screen.findByRole("button", {
          name: "Copiar comando de instalação (dev)",
        }),
      );

      expect(await navigator.clipboard.readText()).toBe("npm i -D drizzle-kit");
    });

    it("sem complementares dev, não mostra a linha npm i -D", async () => {
      vi.mocked(getLibrary).mockResolvedValue({
        ...library,
        package: linkedPackage,
        companionPackages: [{ packageName: "pg", dev: false }],
      });
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      expect(await screen.findByText("npm i drizzle-orm pg")).not.toBeNull();
      expect(screen.queryByText(/npm i -D/)).toBeNull();
      expect(
        screen.queryByRole("button", {
          name: "Copiar comando de instalação (dev)",
        }),
      ).toBeNull();
    });

    it("sem vínculo npm, não mostra 'Instalação'", async () => {
      vi.mocked(getLibrary).mockResolvedValue(library);
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      await screen.findByRole("button", { name: /vincular ao npm/i });
      expect(screen.queryByText("Instalação")).toBeNull();
      expect(
        screen.queryByRole("button", { name: "Copiar comando de instalação" }),
      ).toBeNull();
    });

    it("mostra 'Configuração' com os arquivos em abas, com botão de copiar", async () => {
      const user = userEvent.setup();
      vi.mocked(getLibrary).mockResolvedValue(library);
      vi.mocked(getLibrarySnippets).mockResolvedValue([
        { id: "s-1", title: "src/db/index.ts", content: snippet, position: 0 },
      ]);
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      const { baseElement } = renderDrawer();

      expect(
        await screen.findByRole("tab", { name: "src/db/index.ts" }),
      ).not.toBeNull();
      expect(screen.getByText("Configuração")).not.toBeNull();
      expect(screen.queryByText("Configuração básica")).toBeNull();
      const blocks = Array.from(baseElement.querySelectorAll("pre"));
      expect(blocks.map((pre) => pre.textContent)).toContain(snippet);

      await user.click(
        screen.getByRole("button", { name: "Copiar src/db/index.ts" }),
      );
      expect(await navigator.clipboard.readText()).toBe(snippet);
    });

    it("sem arquivos, mostra 'Nenhuma configuração.'", async () => {
      vi.mocked(getLibrary).mockResolvedValue(library);
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      renderDrawer();

      expect(await screen.findByText("Nenhuma configuração.")).not.toBeNull();
      expect(screen.queryByRole("tab")).toBeNull();
    });
  });

  it("o título fica fixo e o resto do detalhe rola, inclusive as ações", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    const title = await screen.findByRole("heading", { name: "drizzle-orm" });
    expect(isInScrollArea(title)).toBe(false);
    expect(
      isInScrollArea(screen.getByText("ORM leve, migrations explícitas")),
    ).toBe(true);
    expect(isInScrollArea(screen.getByRole("button", { name: "Editar" }))).toBe(
      true,
    );
  });

  it("mostra 'Sem categoria' quando a biblioteca não tem categoryId", async () => {
    vi.mocked(getLibrary).mockResolvedValue({ ...library, categoryId: null });
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText("Sem categoria")).not.toBeNull();
    });
  });

  it("mostra 'Sem notas' quando a biblioteca não tem notas", async () => {
    vi.mocked(getLibrary).mockResolvedValue({ ...library, notes: null });
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText("Sem notas.")).not.toBeNull();
    });
  });

  it("mostra mensagem de erro quando a biblioteca não existe", async () => {
    vi.mocked(getLibrary).mockRejectedValue(
      new GetLibraryError("Biblioteca não encontrada"),
    );
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText("Biblioteca não encontrada")).not.toBeNull();
    });
  });

  it("mostra as tags associadas à biblioteca", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    vi.mocked(listLibraryTags).mockResolvedValue([
      { id: "tag-1", name: "orm", createdAt: "2026-09-05T00:00:00.000Z" },
    ]);
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText("orm")).not.toBeNull();
    });
  });

  it("mostra mensagem de estado vazio quando a biblioteca não tem tags", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    vi.mocked(listLibraryTags).mockResolvedValue([]);
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText(/nenhuma tag associada/i)).not.toBeNull();
    });
  });

  it("mostra a tabela de projetos onde a biblioteca é usada", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([
      {
        id: "project-1",
        userId: "user-1",
        name: "DevLib",
        description: "Catálogo pessoal",
        version: "1.2.3",
        createdAt: "2026-09-01T00:00:00.000Z",
        updatedAt: "2026-09-01T00:00:00.000Z",
      },
    ]);
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText("DevLib")).not.toBeNull();
    });
    expect(screen.getByText("1.2.3")).not.toBeNull();
  });

  it("mostra mensagem de estado vazio quando a biblioteca não está associada a nenhum projeto", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    renderDrawer();

    await waitFor(() => {
      expect(
        screen.getByText(/não está associada a nenhum projeto/i),
      ).not.toBeNull();
    });
  });

  it("mostra mensagem de erro quando a busca dos projetos falha", async () => {
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockRejectedValue(
      new GetLibraryProjectsError("Biblioteca não encontrada"),
    );
    renderDrawer();

    await waitFor(() => {
      expect(screen.getByText("Biblioteca não encontrada")).not.toBeNull();
    });
  });

  it("chama onOpenChange(false) ao clicar em Fechar", async () => {
    const user = userEvent.setup();
    vi.mocked(getLibrary).mockResolvedValue(library);
    vi.mocked(getLibraryProjects).mockResolvedValue([]);
    const { onOpenChange } = renderDrawer();

    await screen.findByText("ORM leve, migrations explícitas");
    await user.click(screen.getByRole("button", { name: /fechar/i }));

    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  describe("modo edição", () => {
    beforeEach(() => {
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
    });

    it("'Editar' é um botão (não leva mais pra /libraries/[id]/edit) e troca o drawer pro formulário", async () => {
      vi.mocked(getLibrary).mockResolvedValue(library);
      const user = userEvent.setup();
      renderDrawer();

      await screen.findByText("ORM leve, migrations explícitas");
      expect(screen.queryByRole("link", { name: "Editar" })).toBeNull();
      await user.click(screen.getByRole("button", { name: "Editar" }));

      expect(
        await screen.findByRole("heading", { name: "Editar biblioteca" }),
      ).not.toBeNull();
      expect(
        (screen.getByLabelText(/nome da biblioteca/i) as HTMLInputElement)
          .value,
      ).toBe("drizzle-orm");
      // o detalhe sai de cena enquanto edita
      expect(screen.queryByText("Usada em")).toBeNull();
    });

    it("Cancelar volta pro detalhe sem salvar", async () => {
      vi.mocked(getLibrary).mockResolvedValue(library);
      const user = userEvent.setup();
      renderDrawer();

      await user.click(await screen.findByRole("button", { name: "Editar" }));
      await user.click(
        await screen.findByRole("button", { name: /cancelar/i }),
      );

      expect(await screen.findByText("Usada em")).not.toBeNull();
      expect(
        screen.queryByRole("heading", { name: "Editar biblioteca" }),
      ).toBeNull();
      expect(updateLibrary).not.toHaveBeenCalled();
    });

    it("Salvar grava e volta pro detalhe já atualizado", async () => {
      const updated = { ...library, name: "drizzle" };
      vi.mocked(getLibrary)
        .mockResolvedValueOnce(library)
        .mockResolvedValue(updated);
      vi.mocked(updateLibrary).mockResolvedValue(updated);
      const user = userEvent.setup();
      renderDrawer();

      await user.click(await screen.findByRole("button", { name: "Editar" }));
      const name = await screen.findByLabelText(/nome da biblioteca/i);
      await user.clear(name);
      await user.type(name, "drizzle");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect(await screen.findByText("Usada em")).not.toBeNull();
      expect(
        await screen.findByRole("heading", { name: "drizzle" }),
      ).not.toBeNull();
    });

    it("fechar no meio da edição e reabrir volta no modo detalhe", async () => {
      vi.mocked(getLibrary).mockResolvedValue(library);
      const user = userEvent.setup();
      const queryClient = new QueryClient();
      const { rerender } = render(
        <QueryClientProvider client={queryClient}>
          <LibraryDetailDrawer libraryId="library-1" onOpenChange={vi.fn()} />
        </QueryClientProvider>,
      );

      await user.click(await screen.findByRole("button", { name: "Editar" }));
      await screen.findByRole("heading", { name: "Editar biblioteca" });

      rerender(
        <QueryClientProvider client={queryClient}>
          <LibraryDetailDrawer libraryId={null} onOpenChange={vi.fn()} />
        </QueryClientProvider>,
      );
      rerender(
        <QueryClientProvider client={queryClient}>
          <LibraryDetailDrawer libraryId="library-1" onOpenChange={vi.fn()} />
        </QueryClientProvider>,
      );

      expect(await screen.findByText("Usada em")).not.toBeNull();
      expect(
        screen.queryByRole("heading", { name: "Editar biblioteca" }),
      ).toBeNull();
    });
  });

  describe("seção Associar a um projeto", () => {
    const project = (id: string, name: string) => ({
      id,
      userId: "user-1",
      name,
      description: null,
      createdAt: "2026-09-01T00:00:00.000Z",
      updatedAt: "2026-09-01T00:00:00.000Z",
    });

    const devlib = project("project-1", "DevLib");
    const gateway = project("project-2", "API Gateway");
    const estudo = project("project-3", "Estudo RN");

    const association = {
      id: "project-library-1",
      projectId: "project-2",
      libraryId: "library-1",
      version: "18.3.1",
      categoryId: null,
      createdAt: "2026-10-31T00:00:00.000Z",
    };

    function setup() {
      vi.mocked(getLibrary).mockResolvedValue(library);
      vi.mocked(getLibraryProjects).mockResolvedValue([
        { ...devlib, version: "1.2.3" },
      ]);
      vi.mocked(listProjects).mockResolvedValue([devlib, gateway, estudo]);
      return userEvent.setup();
    }

    async function selectProject(
      user: ReturnType<typeof userEvent.setup>,
      name: string,
    ) {
      await user.click(
        await screen.findByRole("combobox", { name: /projeto/i }),
      );
      await user.click(await screen.findByRole("option", { name }));
    }

    it("lista no select só os projetos do usuário que ainda não usam a biblioteca", async () => {
      const user = setup();
      renderDrawer();

      await user.click(
        await screen.findByRole("combobox", { name: /projeto/i }),
      );

      expect(
        (await screen.findAllByRole("option")).map((o) => o.textContent),
      ).toEqual(["API Gateway", "Estudo RN"]);
    });

    it("coloca o botão Associar no rodapé, na mesma linha de Editar e Fechar", async () => {
      setup();
      renderDrawer();

      const associate = await screen.findByRole("button", {
        name: /associar/i,
      });
      const footer = associate.parentElement as HTMLElement;

      expect(
        footer.contains(screen.getByRole("button", { name: "Editar" })),
      ).toBe(true);
      expect(
        footer.contains(screen.getByRole("button", { name: /fechar/i })),
      ).toBe(true);
    });

    it("desabilita o botão Associar enquanto nenhum projeto é selecionado", async () => {
      setup();
      renderDrawer();

      const button = await screen.findByRole("button", { name: /associar/i });

      expect((button as HTMLButtonElement).disabled).toBe(true);
    });

    it("associa com a versão sem espaços nas pontas e recarrega a lista 'Usada em'", async () => {
      const user = setup();
      vi.mocked(associateLibraryToProject).mockResolvedValue(association);
      renderDrawer();

      await selectProject(user, "API Gateway");
      await user.type(
        screen.getByRole("textbox", { name: /versão/i }),
        "  18.3.1  ",
      );
      await user.click(screen.getByRole("button", { name: /associar/i }));

      await waitFor(() => {
        expect(associateLibraryToProject).toHaveBeenCalledWith("project-2", {
          libraryId: "library-1",
          version: "18.3.1",
        });
      });
      await waitFor(() => {
        expect(getLibraryProjects).toHaveBeenCalledTimes(2);
      });
      expect(
        (screen.getByRole("textbox", { name: /versão/i }) as HTMLInputElement)
          .value,
      ).toBe("");
    });

    it("associa sem versão omitindo o campo quando ele fica vazio", async () => {
      const user = setup();
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        version: null,
      });
      renderDrawer();

      await selectProject(user, "Estudo RN");
      await user.type(screen.getByRole("textbox", { name: /versão/i }), "   ");
      await user.click(screen.getByRole("button", { name: /associar/i }));

      await waitFor(() => {
        expect(associateLibraryToProject).toHaveBeenCalledWith("project-3", {
          libraryId: "library-1",
        });
      });
    });

    it("mostra erro de validação e não chama a API quando a versão passa de 100 caracteres", async () => {
      const user = setup();
      renderDrawer();

      await selectProject(user, "API Gateway");
      await user.type(
        screen.getByRole("textbox", { name: /versão/i }),
        "1".repeat(101),
      );
      await user.click(screen.getByRole("button", { name: /associar/i }));

      expect(await screen.findByText(/no máximo 100/i)).not.toBeNull();
      expect(associateLibraryToProject).not.toHaveBeenCalled();
    });

    it("mostra inline a mensagem de erro da API", async () => {
      const user = setup();
      vi.mocked(associateLibraryToProject).mockRejectedValue(
        new AssociateLibraryToProjectError(
          "Essa biblioteca já está associada ao projeto",
        ),
      );
      renderDrawer();

      await selectProject(user, "API Gateway");
      await user.click(screen.getByRole("button", { name: /associar/i }));

      expect(
        await screen.findByText("Essa biblioteca já está associada ao projeto"),
      ).not.toBeNull();
    });

    it("mostra estado vazio quando o usuário não tem projetos", async () => {
      vi.mocked(getLibrary).mockResolvedValue(library);
      vi.mocked(getLibraryProjects).mockResolvedValue([]);
      vi.mocked(listProjects).mockResolvedValue([]);
      renderDrawer();

      expect(
        await screen.findByText(/você ainda não tem projetos/i),
      ).not.toBeNull();
      expect(screen.queryByRole("combobox", { name: /projeto/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /associar/i })).toBeNull();
    });

    it("mostra estado vazio quando a biblioteca já está em todos os projetos do usuário", async () => {
      vi.mocked(getLibrary).mockResolvedValue(library);
      vi.mocked(getLibraryProjects).mockResolvedValue([
        { ...devlib, version: "1.2.3" },
      ]);
      vi.mocked(listProjects).mockResolvedValue([devlib]);
      renderDrawer();

      expect(
        await screen.findByText(/já associada a todos os seus projetos/i),
      ).not.toBeNull();
      expect(screen.queryByRole("combobox", { name: /projeto/i })).toBeNull();
      expect(screen.queryByRole("button", { name: /associar/i })).toBeNull();
    });
  });

  describe("ação Remover na lista 'Usada em'", () => {
    const usedIn = [
      {
        id: "project-1",
        userId: "user-1",
        name: "DevLib",
        description: null,
        version: "1.2.3",
        createdAt: "2026-09-01T00:00:00.000Z",
        updatedAt: "2026-09-01T00:00:00.000Z",
      },
      {
        id: "project-2",
        userId: "user-1",
        name: "API Gateway",
        description: null,
        version: null,
        createdAt: "2026-09-01T00:00:00.000Z",
        updatedAt: "2026-09-01T00:00:00.000Z",
      },
    ];

    function setup() {
      vi.mocked(getLibrary).mockResolvedValue(library);
      vi.mocked(getLibraryProjects).mockResolvedValue(usedIn);
      return userEvent.setup();
    }

    it("mostra um botão Remover por projeto da lista", async () => {
      setup();
      renderDrawer();

      expect(
        await screen.findByRole("button", { name: "Remover de DevLib" }),
      ).not.toBeNull();
      expect(
        screen.getByRole("button", { name: "Remover de API Gateway" }),
      ).not.toBeNull();
    });

    it("pede confirmação e não chama a API ao cancelar", async () => {
      const user = setup();
      renderDrawer();

      await user.click(
        await screen.findByRole("button", { name: "Remover de DevLib" }),
      );
      const dialog = await screen.findByRole("alertdialog");

      expect(dialog.textContent).toMatch(/drizzle-orm/);
      expect(dialog.textContent).toMatch(/DevLib/);
      await user.click(screen.getByRole("button", { name: "Cancelar" }));

      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).toBeNull();
      });
      expect(removeLibraryFromProject).not.toHaveBeenCalled();
    });

    it("remove a associação ao confirmar e recarrega a lista 'Usada em'", async () => {
      const user = setup();
      vi.mocked(removeLibraryFromProject).mockResolvedValue(undefined);
      renderDrawer();

      await user.click(
        await screen.findByRole("button", { name: "Remover de DevLib" }),
      );
      await screen.findByRole("alertdialog");
      await user.click(screen.getByRole("button", { name: "Remover" }));

      await waitFor(() => {
        expect(removeLibraryFromProject).toHaveBeenCalledWith(
          "project-1",
          "library-1",
        );
      });
      await waitFor(() => {
        expect(getLibraryProjects).toHaveBeenCalledTimes(2);
      });
      await waitFor(() => {
        expect(screen.queryByRole("alertdialog")).toBeNull();
      });
    });

    it("mostra inline a mensagem de erro da API quando a remoção falha", async () => {
      const user = setup();
      vi.mocked(removeLibraryFromProject).mockRejectedValue(
        new RemoveLibraryFromProjectError(
          "Biblioteca não associada a esse projeto",
        ),
      );
      renderDrawer();

      await user.click(
        await screen.findByRole("button", { name: "Remover de DevLib" }),
      );
      await screen.findByRole("alertdialog");
      await user.click(screen.getByRole("button", { name: "Remover" }));

      expect(
        await screen.findByText("Biblioteca não associada a esse projeto"),
      ).not.toBeNull();
    });
  });
});
