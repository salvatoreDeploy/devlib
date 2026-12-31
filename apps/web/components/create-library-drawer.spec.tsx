import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CreateLibraryDrawer } from "./create-library-drawer";
import {
  createLibrary,
  CreateLibraryError,
  getLibrariesCatalog,
  linkLibraryPackage,
  LinkLibraryPackageError,
  type LibraryCatalogItem,
  type LibraryDetail,
} from "../lib/api/libraries";
import {
  searchNpmPackages,
  type NpmPackageSearchResult,
} from "../lib/api/packages";
import { getCategories, getProjectCategories } from "../lib/api/categories";
import {
  associateLibraryToProject,
  AssociateLibraryToProjectError,
  getProjectLibraries,
} from "../lib/api/projects";
import {
  replaceLibrarySnippets,
  ReplaceLibrarySnippetsError,
} from "../lib/api/snippets";
import { isInScrollArea } from "../test/sheet-layout";

vi.mock("../lib/api/libraries", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/libraries")>(
    "../lib/api/libraries",
  );
  return {
    ...actual,
    createLibrary: vi.fn(),
    getLibrariesCatalog: vi.fn(),
    linkLibraryPackage: vi.fn(),
  };
});

vi.mock("../lib/api/packages", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/packages")>(
    "../lib/api/packages",
  );
  return { ...actual, searchNpmPackages: vi.fn() };
});

vi.mock("../lib/api/categories", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/categories")>(
    "../lib/api/categories",
  );
  return { ...actual, getCategories: vi.fn(), getProjectCategories: vi.fn() };
});

vi.mock("../lib/api/projects", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/projects")>(
    "../lib/api/projects",
  );
  return {
    ...actual,
    associateLibraryToProject: vi.fn(),
    getProjectLibraries: vi.fn(),
  };
});

vi.mock("../lib/api/snippets", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/snippets")>(
    "../lib/api/snippets",
  );
  return { ...actual, replaceLibrarySnippets: vi.fn() };
});

// abre "+ Configuração" e preenche o primeiro arquivo
async function addConfigFile(
  user: ReturnType<typeof userEvent.setup>,
  title: string,
  content: string,
) {
  await user.click(screen.getByRole("button", { name: "+ Configuração" }));
  if (title) await user.type(screen.getByLabelText("Nome do arquivo 1"), title);
  await user.click(screen.getByLabelText("Conteúdo do arquivo 1"));
  if (content) await user.paste(content);
}

const savedSnippet = {
  id: "snippet-1",
  title: "drizzle.config.ts",
  content: "  dialect: 'postgresql',\n",
  position: 0,
};

const category = {
  id: "category-1",
  projectId: null,
  name: "ORM",
  createdAt: "2026-09-03T00:00:00.000Z",
};

const drizzleOrm: NpmPackageSearchResult = {
  name: "drizzle-orm",
  version: "0.44.2",
  description: "Drizzle ORM is a lightweight TypeScript ORM",
};
const drizzleSeed: NpmPackageSearchResult = {
  name: "drizzle-seed",
  version: "0.3.1",
  description: null,
};

function linkedDetail(libraryId: string, packageName: string): LibraryDetail {
  return {
    id: libraryId,
    name: packageName,
    categoryId: null,
    notes: null,
    createdAt: "2026-09-03T00:00:00.000Z",
    updatedAt: "2026-09-03T00:00:00.000Z",
    package: {
      ecosystem: "npm",
      name: packageName,
      latestVersion: "0.44.2",
      deprecated: null,
      description: null,
      license: "Apache-2.0",
      homepageUrl: null,
      repositoryUrl: null,
      checkedAt: "2026-12-12T00:00:00.000Z",
      peerDependencies: [],
    },
    companionPackages: [],
  };
}

// busca "drizzle" no npm e escolhe o pacote pelo nome
async function pickNpmPackage(name: RegExp) {
  fireEvent.change(screen.getByLabelText(/buscar no npm/i), {
    target: { value: "drizzle" },
  });
  fireEvent.click(await screen.findByRole("option", { name }));
}

function renderDrawer(onCreated = vi.fn()) {
  const queryClient = new QueryClient();
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  return {
    onCreated,
    invalidateSpy,
    ...render(
      <QueryClientProvider client={queryClient}>
        <CreateLibraryDrawer
          open
          onOpenChange={vi.fn()}
          onCreated={onCreated}
        />
      </QueryClientProvider>,
    ),
  };
}

describe("CreateLibraryDrawer", () => {
  beforeEach(() => {
    vi.mocked(createLibrary).mockReset();
    vi.mocked(getCategories).mockReset();
    vi.mocked(getCategories).mockResolvedValue([category]);
    vi.mocked(getLibrariesCatalog).mockReset();
    vi.mocked(getProjectLibraries).mockReset();
    vi.mocked(associateLibraryToProject).mockReset();
    vi.mocked(linkLibraryPackage).mockReset();
    vi.mocked(searchNpmPackages).mockReset();
    vi.mocked(searchNpmPackages).mockResolvedValue([drizzleOrm, drizzleSeed]);
    vi.mocked(replaceLibrarySnippets).mockReset();
  });

  it("renderiza título e campos de nome, categoria e notas quando aberto", async () => {
    renderDrawer();

    expect(screen.getByText("Criar biblioteca")).not.toBeNull();
    await waitFor(() => {
      expect(screen.getByLabelText(/nome da biblioteca/i)).not.toBeNull();
    });
    expect(screen.getByLabelText(/categoria/i)).not.toBeNull();
    expect(screen.getByLabelText(/notas/i)).not.toBeNull();
  });

  it("sem projeto, não mostra a busca no catálogo nem o campo de versão", () => {
    renderDrawer();

    expect(screen.queryByLabelText(/buscar no catálogo/i)).toBeNull();
    expect(screen.queryByLabelText(/^versão$/i)).toBeNull();
    expect(getLibrariesCatalog).not.toHaveBeenCalled();
  });

  it("não renderiza o conteúdo quando fechado", () => {
    const queryClient = new QueryClient();
    render(
      <QueryClientProvider client={queryClient}>
        <CreateLibraryDrawer
          open={false}
          onOpenChange={vi.fn()}
          onCreated={vi.fn()}
        />
      </QueryClientProvider>,
    );

    expect(screen.queryByText("Criar biblioteca")).toBeNull();
  });

  it("mostra o campo Tags desabilitado com o aviso de que só fica disponível após salvar", () => {
    renderDrawer();

    const tagButton = screen.getByRole("button", { name: /\+ tag/i });
    expect(tagButton.hasAttribute("disabled")).toBe(true);
    expect(
      screen.getByText(/disponível depois de salvar a biblioteca/i),
    ).not.toBeNull();
  });

  it("mostra erro de validação e não chama a API quando o nome está vazio", async () => {
    renderDrawer();

    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => {
      expect(screen.getByText(/nome é obrigatório/i)).not.toBeNull();
    });
    expect(createLibrary).not.toHaveBeenCalled();
  });

  it("chama createLibrary e onCreated com a categoria selecionada", async () => {
    const library = {
      id: "library-1",
      name: "drizzle-orm",
      categoryId: "category-1",
      notes: "ORM leve",
      createdAt: "2026-09-03T00:00:00.000Z",
      updatedAt: "2026-09-03T00:00:00.000Z",
    };
    vi.mocked(createLibrary).mockResolvedValue(library);
    const user = userEvent.setup();
    const { onCreated } = renderDrawer();
    await waitFor(() =>
      expect(screen.getByLabelText(/nome da biblioteca/i)).not.toBeNull(),
    );

    fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
      target: { value: "drizzle-orm" },
    });
    fireEvent.change(screen.getByLabelText(/notas/i), {
      target: { value: "ORM leve" },
    });
    await user.click(screen.getByRole("combobox", { name: /categoria/i }));
    await user.click(await screen.findByRole("option", { name: "ORM" }));

    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => {
      expect(onCreated).toHaveBeenCalledWith(library);
    });
    expect(vi.mocked(createLibrary).mock.calls[0]).toEqual([
      { name: "drizzle-orm", categoryId: "category-1", notes: "ORM leve" },
    ]);
  });

  it("chama createLibrary sem categoryId quando nenhuma categoria é selecionada", async () => {
    vi.mocked(createLibrary).mockResolvedValue({
      id: "library-1",
      name: "drizzle-orm",
      categoryId: null,
      notes: null,
      createdAt: "2026-09-03T00:00:00.000Z",
      updatedAt: "2026-09-03T00:00:00.000Z",
    });
    renderDrawer();
    await waitFor(() =>
      expect(screen.getByLabelText(/nome da biblioteca/i)).not.toBeNull(),
    );

    fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
      target: { value: "drizzle-orm" },
    });
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => {
      expect(vi.mocked(createLibrary).mock.calls[0]).toEqual([
        { name: "drizzle-orm" },
      ]);
    });
  });

  it("mostra a mensagem de erro da API quando a criação falha", async () => {
    vi.mocked(createLibrary).mockRejectedValue(
      new CreateLibraryError(
        'Já existe uma biblioteca com o nome "drizzle-orm"',
      ),
    );
    const { onCreated } = renderDrawer();
    await waitFor(() =>
      expect(screen.getByLabelText(/nome da biblioteca/i)).not.toBeNull(),
    );

    fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
      target: { value: "drizzle-orm" },
    });
    fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => {
      expect(
        screen.getByText('Já existe uma biblioteca com o nome "drizzle-orm"'),
      ).not.toBeNull();
    });
    expect(onCreated).not.toHaveBeenCalled();
  });

  describe("busca no npm", () => {
    const created = {
      id: "library-new",
      name: "drizzle-orm",
      categoryId: null,
      notes: "Drizzle ORM is a lightweight TypeScript ORM",
      createdAt: "2026-09-03T00:00:00.000Z",
      updatedAt: "2026-09-03T00:00:00.000Z",
    };

    it("mostra o campo 'Buscar no npm' também fora de um projeto", () => {
      renderDrawer();

      expect(screen.getByLabelText(/buscar no npm/i)).not.toBeNull();
    });

    it("escolher um pacote preenche o nome e sugere a descrição como nota", async () => {
      renderDrawer();

      await pickNpmPackage(/drizzle-orm/);

      expect(
        (screen.getByLabelText(/nome da biblioteca/i) as HTMLInputElement)
          .value,
      ).toBe("drizzle-orm");
      expect(
        (screen.getByLabelText(/notas/i) as HTMLTextAreaElement).value,
      ).toBe("Drizzle ORM is a lightweight TypeScript ORM");
      expect(screen.getByText(/será vinculada ao npm/i)).not.toBeNull();
    });

    it("o nome do pacote substitui o que já estava digitado no nome", async () => {
      renderDrawer();
      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "drizzle" },
      });

      await pickNpmPackage(/drizzle-orm/);

      expect(
        (screen.getByLabelText(/nome da biblioteca/i) as HTMLInputElement)
          .value,
      ).toBe("drizzle-orm");
    });

    it("não sobrescreve notas já escritas", async () => {
      renderDrawer();
      fireEvent.change(screen.getByLabelText(/notas/i), {
        target: { value: "minha nota" },
      });

      await pickNpmPackage(/drizzle-orm/);

      expect(
        (screen.getByLabelText(/notas/i) as HTMLTextAreaElement).value,
      ).toBe("minha nota");
    });

    it("pacote sem descrição deixa as notas como estão", async () => {
      renderDrawer();

      await pickNpmPackage(/drizzle-seed/);

      expect(
        (screen.getByLabelText(/notas/i) as HTMLTextAreaElement).value,
      ).toBe("");
    });

    it("Salvar com pacote escolhido cria a biblioteca e já vincula ao npm", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      vi.mocked(linkLibraryPackage).mockResolvedValue(
        linkedDetail("library-new", "drizzle-orm"),
      );
      const { onCreated, invalidateSpy } = renderDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
      expect(vi.mocked(createLibrary).mock.calls[0]).toEqual([
        {
          name: "drizzle-orm",
          notes: "Drizzle ORM is a lightweight TypeScript ORM",
        },
      ]);
      expect(linkLibraryPackage).toHaveBeenCalledWith(
        "library-new",
        "drizzle-orm",
      );
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["libraries-catalog"],
      });
    });

    it("o vínculo vai pro pacote escolhido mesmo se o nome for editado depois", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        ...created,
        name: "Drizzle",
      });
      vi.mocked(linkLibraryPackage).mockResolvedValue(
        linkedDetail("library-new", "drizzle-orm"),
      );
      const { onCreated } = renderDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "Drizzle" },
      });
      fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => expect(onCreated).toHaveBeenCalled());
      expect(vi.mocked(createLibrary).mock.calls[0][0].name).toBe("Drizzle");
      expect(linkLibraryPackage).toHaveBeenCalledWith(
        "library-new",
        "drizzle-orm",
      );
    });

    it("desfazer a escolha cria sem vínculo e mantém os campos preenchidos", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      const { onCreated } = renderDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.click(
        screen.getByRole("button", {
          name: /não vincular ao npm \(drizzle-orm\)/i,
        }),
      );

      expect(screen.queryByText(/será vinculada ao npm/i)).toBeNull();
      expect(
        (screen.getByLabelText(/nome da biblioteca/i) as HTMLInputElement)
          .value,
      ).toBe("drizzle-orm");

      fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
      expect(linkLibraryPackage).not.toHaveBeenCalled();
    });

    it("sem pacote escolhido, salva sem vincular", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      const { onCreated } = renderDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "drizzle-orm" },
      });
      fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => expect(onCreated).toHaveBeenCalled());
      expect(linkLibraryPackage).not.toHaveBeenCalled();
    });

    it("quando a criação dá certo mas o vínculo falha, avisa com o motivo e mantém o drawer aberto", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      vi.mocked(linkLibraryPackage).mockRejectedValue(
        new LinkLibraryPackageError(
          'Pacote "drizzle-orm" já está vinculado à biblioteca "drizzle"',
        ),
      );
      const { onCreated, invalidateSpy } = renderDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

      const alert = await screen.findByText(
        /biblioteca criada, mas não foi possível vinculá-la ao npm/i,
      );
      expect(alert.textContent).toContain(
        'Pacote "drizzle-orm" já está vinculado à biblioteca "drizzle"',
      );
      expect(alert.textContent).toMatch(/vincule pelo detalhe da biblioteca/i);
      expect(onCreated).not.toHaveBeenCalled();
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["libraries-catalog"],
      });
    });

    it("se a criação falha, não tenta vincular", async () => {
      vi.mocked(createLibrary).mockRejectedValue(
        new CreateLibraryError("Já existe uma biblioteca com esse nome"),
      );
      renderDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

      expect(
        await screen.findByText(/já existe uma biblioteca com esse nome/i),
      ).not.toBeNull();
      expect(linkLibraryPackage).not.toHaveBeenCalled();
    });
  });

  describe("arquivos de configuração", () => {
    const created = {
      id: "library-1",
      name: "drizzle-orm",
      categoryId: null,
      notes: null,
      createdAt: "2026-09-03T00:00:00.000Z",
      updatedAt: "2026-09-03T00:00:00.000Z",
    };

    it("começa recolhido: só '+ Configuração', sem campos de arquivo", () => {
      renderDrawer();

      expect(
        screen.getByRole("button", { name: "+ Configuração" }),
      ).not.toBeNull();
      expect(screen.queryByLabelText("Nome do arquivo 1")).toBeNull();
    });

    it("Salvar cria a biblioteca e depois grava os arquivos pelo PUT (título com trim, conteúdo como digitado)", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      vi.mocked(replaceLibrarySnippets).mockResolvedValue([savedSnippet]);
      const user = userEvent.setup();
      const { onCreated } = renderDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "drizzle-orm" },
      });
      await addConfigFile(
        user,
        " drizzle.config.ts ",
        "  dialect: 'postgresql',\n",
      );
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => expect(onCreated).toHaveBeenCalledWith(created));
      expect(vi.mocked(createLibrary).mock.calls[0]).toEqual([
        { name: "drizzle-orm" },
      ]);
      expect(replaceLibrarySnippets).toHaveBeenCalledWith("library-1", [
        { title: "drizzle.config.ts", content: "  dialect: 'postgresql',\n" },
      ]);
      expect(vi.mocked(createLibrary).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(replaceLibrarySnippets).mock.invocationCallOrder[0],
      );
    });

    it("sem arquivos, não chama o PUT", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      const { onCreated } = renderDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "drizzle-orm" },
      });
      fireEvent.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => expect(onCreated).toHaveBeenCalled());
      expect(replaceLibrarySnippets).not.toHaveBeenCalled();
    });

    it("arquivo inválido bloqueia a criação", async () => {
      const user = userEvent.setup();
      renderDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "drizzle-orm" },
      });
      await addConfigFile(user, "", "x");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect(await screen.findByText("Dê um nome ao arquivo")).not.toBeNull();
      expect(createLibrary).not.toHaveBeenCalled();
    });

    it("se o PUT falha, avisa que a biblioteca foi criada e mantém o drawer aberto", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      vi.mocked(replaceLibrarySnippets).mockRejectedValue(
        new ReplaceLibrarySnippetsError(
          "Títulos de arquivo não podem se repetir",
        ),
      );
      const user = userEvent.setup();
      const { onCreated, invalidateSpy } = renderDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "drizzle-orm" },
      });
      await addConfigFile(user, ".env", "DB_URL=");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Biblioteca criada, mas os arquivos de configuração não foram salvos: Títulos de arquivo não podem se repetir. Adicione pelo detalhe da biblioteca.",
      );
      expect(onCreated).not.toHaveBeenCalled();
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["libraries-catalog"],
      });
    });

    it("vínculo npm e arquivos são independentes: o vínculo falhando, o PUT é tentado e os dois avisos aparecem", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      vi.mocked(linkLibraryPackage).mockRejectedValue(
        new LinkLibraryPackageError("Não foi possível consultar o npm agora."),
      );
      vi.mocked(replaceLibrarySnippets).mockRejectedValue(
        new ReplaceLibrarySnippetsError("erro nos arquivos"),
      );
      const user = userEvent.setup();
      renderDrawer();

      await pickNpmPackage(/drizzle-orm/);
      await addConfigFile(user, ".env", "DB_URL=");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).toMatch(
        /biblioteca criada, mas não foi possível vinculá-la ao npm/i,
      );
      expect(alert.textContent).toContain(
        "os arquivos de configuração não foram salvos: erro nos arquivos",
      );
      expect(replaceLibrarySnippets).toHaveBeenCalled();
    });

    it("vínculo npm ok e PUT falhando: só o aviso dos arquivos", async () => {
      vi.mocked(createLibrary).mockResolvedValue(created);
      vi.mocked(linkLibraryPackage).mockResolvedValue(
        linkedDetail("library-1", "drizzle-orm"),
      );
      vi.mocked(replaceLibrarySnippets).mockRejectedValue(
        new ReplaceLibrarySnippetsError("erro nos arquivos"),
      );
      const user = userEvent.setup();
      renderDrawer();

      await pickNpmPackage(/drizzle-orm/);
      await addConfigFile(user, ".env", "DB_URL=");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      const alert = await screen.findByRole("alert");
      expect(alert.textContent).not.toMatch(/vinculá-la ao npm/i);
      expect(alert.textContent).toContain("erro nos arquivos");
      expect(linkLibraryPackage).toHaveBeenCalled();
    });
  });

  describe("aberto de dentro de um projeto", () => {
    const project = { id: "project-1", name: "DevLib" };

    function catalogLibrary(
      id: string,
      name: string,
      categoryId = null as string | null,
    ): LibraryCatalogItem {
      return {
        id,
        name,
        categoryId,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
        projectsCount: 0,
        effectiveCategories: [],
        status: null,
        latestVersion: null,
        outdatedProjects: [],
      };
    }

    // simula o servidor: ILIKE no nome, ordem por nome, página de 10 + total
    function serveCatalog(libraries: LibraryCatalogItem[]) {
      vi.mocked(getLibrariesCatalog).mockImplementation(async ({ q }) => {
        const term = (q ?? "").toLowerCase();
        const matches = libraries
          .filter((library) => library.name.toLowerCase().includes(term))
          .sort((a, b) => a.name.localeCompare(b.name));
        return {
          items: matches.slice(0, 10),
          total: matches.length,
          page: 1,
          pageSize: 10,
        };
      });
    }

    const projectCategory = {
      id: "category-own",
      projectId: "project-1",
      name: "Infra interna",
      createdAt: "2026-09-03T00:00:00.000Z",
    };

    const association = {
      id: "association-1",
      projectId: "project-1",
      libraryId: "library-1",
      version: null,
      categoryId: null,
      createdAt: "2026-09-03T00:00:00.000Z",
    };

    function renderProjectDrawer(onCreated = vi.fn()) {
      const queryClient = new QueryClient();
      const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
      return {
        onCreated,
        invalidateSpy,
        ...render(
          <QueryClientProvider client={queryClient}>
            <CreateLibraryDrawer
              open
              onOpenChange={vi.fn()}
              onCreated={onCreated}
              project={project}
            />
          </QueryClientProvider>,
        ),
      };
    }

    beforeEach(() => {
      serveCatalog([
        catalogLibrary("library-1", "drizzle-orm", "category-1"),
        catalogLibrary("library-2", "drizzle-kit"),
        catalogLibrary("library-3", "zod"),
      ]);
      vi.mocked(getProjectLibraries).mockResolvedValue([]);
      vi.mocked(getProjectCategories).mockReset();
      vi.mocked(getProjectCategories).mockResolvedValue([
        category,
        projectCategory,
      ]);
    });

    it("mostra título, descrição com o nome do projeto e botão Criar e associar", () => {
      renderProjectDrawer();

      expect(screen.getByText("Adicionar biblioteca")).not.toBeNull();
      expect(
        screen.getByText(
          /busque no catálogo ou crie uma nova biblioteca para DevLib/i,
        ),
      ).not.toBeNull();
      expect(
        screen.getByRole("button", { name: /criar e associar/i }),
      ).not.toBeNull();
    });

    it("não consulta o catálogo nem mostra resultados antes de digitar na busca", async () => {
      renderProjectDrawer();

      await waitFor(() => expect(getProjectLibraries).toHaveBeenCalled());
      expect(getLibrariesCatalog).not.toHaveBeenCalled();
      expect(screen.queryByRole("option", { name: /drizzle-orm/ })).toBeNull();
    });

    it("consulta GET /libraries/catalog com o termo só depois do debounce, uma vez só", async () => {
      renderProjectDrawer();
      const input = screen.getByLabelText(/buscar no catálogo/i);

      fireEvent.change(input, { target: { value: "d" } });
      fireEvent.change(input, { target: { value: "dr" } });
      fireEvent.change(input, { target: { value: "drizz" } });

      expect(getLibrariesCatalog).not.toHaveBeenCalled();
      expect(screen.getByText("buscando...")).not.toBeNull();

      await screen.findByRole("option", { name: /drizzle-orm/ });
      expect(getLibrariesCatalog).toHaveBeenCalledTimes(1);
      expect(getLibrariesCatalog).toHaveBeenCalledWith({ q: "drizz" });
    });

    it("filtra o catálogo pelo termo, sem diferenciar maiúsculas, com o chip da categoria", async () => {
      renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "DRIZZ" },
      });

      const result = await screen.findByRole("option", { name: /drizzle-orm/ });
      expect(result.textContent).toMatch(/ORM/);
      expect(
        screen.getByRole("option", { name: /drizzle-kit/ }),
      ).not.toBeNull();
      expect(screen.queryByRole("option", { name: /zod/ })).toBeNull();
    });

    it("mostra as bibliotecas que já estão no projeto marcadas e sem deixar selecionar", async () => {
      vi.mocked(getProjectLibraries).mockResolvedValue([
        {
          id: "library-1",
          name: "drizzle-orm",
          categoryId: "category-1",
          notes: null,
          version: null,
          projectCategoryId: null,
          status: null,
          latestVersion: null,
          createdAt: "2026-09-03T00:00:00.000Z",
          updatedAt: "2026-09-03T00:00:00.000Z",
        },
      ]);
      renderProjectDrawer();
      await waitFor(() =>
        expect(getProjectLibraries).toHaveBeenCalledWith("project-1"),
      );

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "drizz" },
      });

      expect(
        await screen.findByRole("option", { name: /drizzle-kit/ }),
      ).not.toBeNull();
      const inProject = screen.getByRole("option", { name: /drizzle-orm/ });
      expect(inProject.getAttribute("aria-disabled")).toBe("true");
      expect(inProject.textContent).toMatch(/já neste projeto/i);

      fireEvent.click(inProject);

      expect(inProject.getAttribute("aria-selected")).toBe("false");
      expect(screen.queryByRole("button", { name: /^associar$/i })).toBeNull();
      expect(
        screen.getByText(
          /já estão neste projeto aparecem marcadas e não podem ser associadas de novo/i,
        ),
      ).not.toBeNull();
    });

    it("mostra até 8 resultados e avisa quantos ficaram de fora", async () => {
      serveCatalog(
        Array.from({ length: 23 }, (_, index) =>
          catalogLibrary(
            `library-${index}`,
            `lib-${String(index).padStart(2, "0")}`,
          ),
        ),
      );
      renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "lib" },
      });

      await waitFor(() => {
        expect(screen.getAllByRole("option")).toHaveLength(8);
      });
      expect(
        screen.getByText("+15 resultados — refine a busca"),
      ).not.toBeNull();
    });

    it("sem nada além dos 8, não mostra o aviso de mais resultados", async () => {
      renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "drizz" },
      });

      await screen.findByRole("option", { name: /drizzle-orm/ });
      expect(screen.queryByText(/refine a busca/i)).toBeNull();
    });

    it("selecionar um resultado e clicar em Associar associa direto com a versão informada", async () => {
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        version: "0.31.2",
      });
      const { onCreated, invalidateSpy } = renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "drizzle-orm" },
      });
      fireEvent.click(
        await screen.findByRole("option", { name: /drizzle-orm/ }),
      );
      fireEvent.change(screen.getByLabelText(/versão no projeto/i), {
        target: { value: "0.31.2" },
      });
      fireEvent.click(screen.getByRole("button", { name: /^associar$/i }));

      await waitFor(() => {
        expect(associateLibraryToProject).toHaveBeenCalledWith("project-1", {
          libraryId: "library-1",
          version: "0.31.2",
        });
      });
      await waitFor(() => {
        expect(onCreated).toHaveBeenCalledWith(
          expect.objectContaining({ id: "library-1", name: "drizzle-orm" }),
        );
      });
      expect(createLibrary).not.toHaveBeenCalled();
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["project-libraries", "project-1"],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["libraries-catalog"],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["projects-overview"],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["library-projects", "library-1"],
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["project-categories", "project-1"],
      });
    });

    it("a lib selecionada na busca oferece a categoria neste projeto, com o padrão mostrando a global dela", async () => {
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        categoryId: "category-own",
      });
      const user = userEvent.setup();
      renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "drizzle-orm" },
      });
      fireEvent.click(
        await screen.findByRole("option", { name: /drizzle-orm/ }),
      );
      const select = screen.getByRole("combobox", {
        name: "Categoria de drizzle-orm neste projeto",
      });
      await waitFor(() => {
        expect(select.textContent).toMatch(/Padrão da biblioteca \(ORM\)/);
      });

      await user.click(select);
      await user.click(
        await screen.findByRole("option", { name: "Infra interna" }),
      );
      await user.click(screen.getByRole("button", { name: /^associar$/i }));

      await waitFor(() => {
        expect(associateLibraryToProject).toHaveBeenCalledWith("project-1", {
          libraryId: "library-1",
          categoryId: "category-own",
        });
      });
    });

    it("é operável só pelo teclado: ↓ foca o primeiro resultado, Enter seleciona e Enter na versão associa", async () => {
      vi.mocked(associateLibraryToProject).mockResolvedValue(association);
      const user = userEvent.setup();
      renderProjectDrawer();

      await user.type(
        screen.getByLabelText(/buscar no catálogo/i),
        "drizzle-orm",
      );
      const option = await screen.findByRole("option", { name: /drizzle-orm/ });
      await user.keyboard("{ArrowDown}");
      expect(document.activeElement).toBe(option);

      await user.keyboard("{Enter}");
      expect(option.getAttribute("aria-selected")).toBe("true");

      await user.click(screen.getByLabelText(/versão no projeto/i));
      await user.keyboard("1.0.0{Enter}");

      await waitFor(() => {
        expect(associateLibraryToProject).toHaveBeenCalledWith("project-1", {
          libraryId: "library-1",
          version: "1.0.0",
        });
      });
      expect(createLibrary).not.toHaveBeenCalled();
    });

    it("Enter na busca não submete o formulário de criação", async () => {
      const user = userEvent.setup();
      renderProjectDrawer();

      await user.type(
        screen.getByLabelText(/buscar no catálogo/i),
        "drizz{Enter}",
      );

      expect(screen.queryByText(/nome é obrigatório/i)).toBeNull();
      expect(createLibrary).not.toHaveBeenCalled();
    });

    it("liga a busca à lista de resultados e anuncia quando nada é encontrado", async () => {
      renderProjectDrawer();
      const input = screen.getByLabelText(/buscar no catálogo/i);

      fireEvent.change(input, { target: { value: "drizz" } });
      const listbox = await screen.findByRole("listbox", {
        name: /bibliotecas do catálogo/i,
      });
      expect(input.getAttribute("aria-controls")).toBe(listbox.id);
      expect(input.getAttribute("aria-expanded")).toBe("true");

      fireEvent.change(input, { target: { value: "inexistente" } });
      expect(
        await screen.findByText(/nenhuma biblioteca encontrada/i),
      ).not.toBeNull();
      expect(input.getAttribute("aria-expanded")).toBe("false");
    });

    it("associa sem version quando a versão fica em branco", async () => {
      vi.mocked(associateLibraryToProject).mockResolvedValue(association);
      renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "drizzle-orm" },
      });
      fireEvent.click(
        await screen.findByRole("option", { name: /drizzle-orm/ }),
      );
      fireEvent.click(screen.getByRole("button", { name: /^associar$/i }));

      await waitFor(() => {
        expect(associateLibraryToProject).toHaveBeenCalledWith("project-1", {
          libraryId: "library-1",
        });
      });
    });

    it("mostra o erro da API quando a associação pela busca falha", async () => {
      vi.mocked(associateLibraryToProject).mockRejectedValue(
        new AssociateLibraryToProjectError(
          "Biblioteca já associada a este projeto",
        ),
      );
      const { onCreated } = renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/buscar no catálogo/i), {
        target: { value: "drizzle-orm" },
      });
      fireEvent.click(
        await screen.findByRole("option", { name: /drizzle-orm/ }),
      );
      fireEvent.click(screen.getByRole("button", { name: /^associar$/i }));

      expect(
        await screen.findByText("Biblioteca já associada a este projeto"),
      ).not.toBeNull();
      expect(onCreated).not.toHaveBeenCalled();
    });

    it("Criar e associar cria a biblioteca e associa ao projeto com a versão", async () => {
      const library = {
        id: "library-new",
        name: "pg-boss",
        categoryId: null,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      };
      vi.mocked(createLibrary).mockResolvedValue(library);
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        libraryId: "library-new",
        version: "10.1.0",
      });
      const { onCreated } = renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "pg-boss" },
      });
      fireEvent.change(screen.getByLabelText(/^versão$/i), {
        target: { value: "10.1.0" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      await waitFor(() => {
        expect(onCreated).toHaveBeenCalledWith(library);
      });
      expect(vi.mocked(createLibrary).mock.calls[0]).toEqual([
        { name: "pg-boss" },
      ]);
      expect(associateLibraryToProject).toHaveBeenCalledWith("project-1", {
        libraryId: "library-new",
        version: "10.1.0",
      });
    });

    it("no formulário de criação, separa 'Categoria no catálogo' de 'Categoria neste projeto' com dica", async () => {
      renderProjectDrawer();

      expect(
        screen.getByRole("combobox", { name: "Categoria no catálogo" }),
      ).not.toBeNull();
      expect(
        await screen.findByRole("combobox", {
          name: "Categoria neste projeto",
        }),
      ).not.toBeNull();
      expect(
        screen.getByText(
          /vale só para este projeto — não altera a biblioteca no catálogo/i,
        ),
      ).not.toBeNull();
    });

    it("o padrão de 'Categoria neste projeto' acompanha a 'Categoria no catálogo' escolhida", async () => {
      const user = userEvent.setup();
      renderProjectDrawer();
      const projectSelect = await screen.findByRole("combobox", {
        name: "Categoria neste projeto",
      });
      expect(projectSelect.textContent).toMatch(
        /Padrão da biblioteca \(sem categoria\)/,
      );

      await user.click(
        screen.getByRole("combobox", { name: "Categoria no catálogo" }),
      );
      await user.click(await screen.findByRole("option", { name: "ORM" }));

      expect(projectSelect.textContent).toMatch(/Padrão da biblioteca \(ORM\)/);
    });

    it("Criar e associar grava a categoria do projeto só na associação", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        id: "library-new",
        name: "pg-boss",
        categoryId: null,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      });
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        libraryId: "library-new",
        categoryId: "category-own",
      });
      const user = userEvent.setup();
      const { onCreated } = renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "pg-boss" },
      });
      await user.click(
        await screen.findByRole("combobox", {
          name: "Categoria neste projeto",
        }),
      );
      await user.click(
        await screen.findByRole("option", { name: "Infra interna" }),
      );
      fireEvent.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      await waitFor(() => expect(onCreated).toHaveBeenCalled());
      expect(vi.mocked(createLibrary).mock.calls[0]).toEqual([
        { name: "pg-boss" },
      ]);
      expect(associateLibraryToProject).toHaveBeenCalledWith("project-1", {
        libraryId: "library-new",
        categoryId: "category-own",
      });
    });

    it("quando a criação dá certo mas a associação falha, avisa que a biblioteca ficou no catálogo", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        id: "library-new",
        name: "pg-boss",
        categoryId: null,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      });
      vi.mocked(associateLibraryToProject).mockRejectedValue(
        new AssociateLibraryToProjectError("erro qualquer"),
      );
      const { onCreated, invalidateSpy } = renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "pg-boss" },
      });
      fireEvent.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      expect(
        await screen.findByText(
          /biblioteca criada no catálogo, mas não foi possível associá-la ao projeto/i,
        ),
      ).not.toBeNull();
      expect(onCreated).not.toHaveBeenCalled();
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["libraries-catalog"],
      });
      expect(invalidateSpy).not.toHaveBeenCalledWith({
        queryKey: ["libraries-overview"],
      });
    });
    it("mostra 'Buscar no npm' na parte de criar uma nova, junto da busca no catálogo", () => {
      renderProjectDrawer();

      expect(screen.getByLabelText(/buscar no catálogo/i)).not.toBeNull();
      expect(screen.getByLabelText(/buscar no npm/i)).not.toBeNull();
    });

    it("Criar e associar com pacote escolhido: cria, associa e por último vincula", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        id: "library-new",
        name: "drizzle-orm",
        categoryId: null,
        notes: "Drizzle ORM is a lightweight TypeScript ORM",
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      });
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        libraryId: "library-new",
      });
      vi.mocked(linkLibraryPackage).mockResolvedValue(
        linkedDetail("library-new", "drizzle-orm"),
      );
      const { onCreated } = renderProjectDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      await waitFor(() => expect(onCreated).toHaveBeenCalled());
      expect(linkLibraryPackage).toHaveBeenCalledWith(
        "library-new",
        "drizzle-orm",
      );
      const order = (fn: unknown) =>
        vi.mocked(fn as () => void).mock.invocationCallOrder[0];
      expect(order(createLibrary)).toBeLessThan(
        order(associateLibraryToProject),
      );
      expect(order(associateLibraryToProject)).toBeLessThan(
        order(linkLibraryPackage),
      );
    });

    it("a versão no projeto não é preenchida com a do npm", async () => {
      renderProjectDrawer();

      await pickNpmPackage(/drizzle-orm/);

      expect(
        (screen.getByLabelText(/^versão$/i) as HTMLInputElement).value,
      ).toBe("");
    });

    it("se a associação falha, não tenta vincular", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        id: "library-new",
        name: "drizzle-orm",
        categoryId: null,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      });
      vi.mocked(associateLibraryToProject).mockRejectedValue(
        new AssociateLibraryToProjectError("erro qualquer"),
      );
      renderProjectDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      expect(
        await screen.findByText(
          /biblioteca criada no catálogo, mas não foi possível associá-la ao projeto/i,
        ),
      ).not.toBeNull();
      expect(linkLibraryPackage).not.toHaveBeenCalled();
    });

    it("se só o vínculo falha, avisa e já atualiza a lista do projeto (a associação foi feita)", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        id: "library-new",
        name: "drizzle-orm",
        categoryId: null,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      });
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        libraryId: "library-new",
      });
      vi.mocked(linkLibraryPackage).mockRejectedValue(
        new LinkLibraryPackageError("Não foi possível consultar o npm agora."),
      );
      const { onCreated, invalidateSpy } = renderProjectDrawer();

      await pickNpmPackage(/drizzle-orm/);
      fireEvent.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      expect(
        await screen.findByText(
          /biblioteca criada, mas não foi possível vinculá-la ao npm/i,
        ),
      ).not.toBeNull();
      expect(onCreated).not.toHaveBeenCalled();
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["project-libraries", "project-1"],
      });
    });

    it("Criar e associar com arquivos: cria, associa e depois grava os arquivos", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        id: "library-new",
        name: "pg-boss",
        categoryId: null,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      });
      vi.mocked(associateLibraryToProject).mockResolvedValue({
        ...association,
        libraryId: "library-new",
      });
      vi.mocked(replaceLibrarySnippets).mockResolvedValue([savedSnippet]);
      const user = userEvent.setup();
      const { onCreated } = renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "pg-boss" },
      });
      await addConfigFile(user, "boss.ts", "new PgBoss(url);");
      await user.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      await waitFor(() => expect(onCreated).toHaveBeenCalled());
      expect(replaceLibrarySnippets).toHaveBeenCalledWith("library-new", [
        { title: "boss.ts", content: "new PgBoss(url);" },
      ]);
      expect(
        vi.mocked(associateLibraryToProject).mock.invocationCallOrder[0],
      ).toBeLessThan(
        vi.mocked(replaceLibrarySnippets).mock.invocationCallOrder[0],
      );
    });

    it("se a associação falha, não grava os arquivos", async () => {
      vi.mocked(createLibrary).mockResolvedValue({
        id: "library-new",
        name: "pg-boss",
        categoryId: null,
        notes: null,
        createdAt: "2026-09-03T00:00:00.000Z",
        updatedAt: "2026-09-03T00:00:00.000Z",
      });
      vi.mocked(associateLibraryToProject).mockRejectedValue(
        new AssociateLibraryToProjectError("erro qualquer"),
      );
      const user = userEvent.setup();
      renderProjectDrawer();

      fireEvent.change(screen.getByLabelText(/nome da biblioteca/i), {
        target: { value: "pg-boss" },
      });
      await addConfigFile(user, "boss.ts", "new PgBoss(url);");
      await user.click(
        screen.getByRole("button", { name: /criar e associar/i }),
      );

      expect(
        await screen.findByText(
          /biblioteca criada no catálogo, mas não foi possível associá-la ao projeto/i,
        ),
      ).not.toBeNull();
      expect(replaceLibrarySnippets).not.toHaveBeenCalled();
    });
  });

  it("título e botões ficam fixos, só os campos rolam; o erro da API aparece na parte fixa", async () => {
    vi.mocked(createLibrary).mockRejectedValue(
      new CreateLibraryError("Já existe uma biblioteca com esse nome"),
    );
    renderDrawer();
    const name = await screen.findByLabelText(/nome da biblioteca/i);

    expect(isInScrollArea(name)).toBe(true);
    expect(isInScrollArea(screen.getByText("Criar biblioteca"))).toBe(false);
    const save = screen.getByRole("button", { name: /salvar/i });
    expect(isInScrollArea(save)).toBe(false);

    fireEvent.change(name, { target: { value: "drizzle-orm" } });
    fireEvent.click(save);

    expect(isInScrollArea(await screen.findByRole("alert"))).toBe(false);
  });
});
