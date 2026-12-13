import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { EditLibraryForm } from "./edit-library-form";
import { updateLibrary, UpdateLibraryError } from "../lib/api/libraries";
import { getCategories } from "../lib/api/categories";
import {
  addTagToLibrary,
  AddTagToLibraryError,
  listLibraryTags,
} from "../lib/api/tags";
import {
  getLibrarySnippets,
  GetLibrarySnippetsError,
  replaceLibrarySnippets,
  ReplaceLibrarySnippetsError,
  type LibrarySnippet,
} from "../lib/api/snippets";

vi.mock("../lib/api/libraries", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/libraries")>(
    "../lib/api/libraries",
  );
  return { ...actual, updateLibrary: vi.fn() };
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
  return { ...actual, listLibraryTags: vi.fn(), addTagToLibrary: vi.fn() };
});

vi.mock("../lib/api/snippets", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/snippets")>(
    "../lib/api/snippets",
  );
  return {
    ...actual,
    getLibrarySnippets: vi.fn(),
    replaceLibrarySnippets: vi.fn(),
  };
});

const library = {
  id: "library-1",
  name: "drizzle-orm",
  categoryId: "category-1",
  notes: "ORM leve",
  configSnippet: null as string | null,
  createdAt: "2026-09-03T00:00:00.000Z",
  updatedAt: "2026-09-03T00:00:00.000Z",
};

const categories = [
  {
    id: "category-1",
    projectId: null,
    name: "ORM",
    createdAt: "2026-09-03T00:00:00.000Z",
  },
  {
    id: "category-2",
    projectId: null,
    name: "Validação",
    createdAt: "2026-09-03T00:00:00.000Z",
  },
];

function renderForm(overrides: Partial<typeof library> = {}) {
  const queryClient = new QueryClient();
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  const onCancel = vi.fn();
  const onSaved = vi.fn();
  render(
    <QueryClientProvider client={queryClient}>
      <EditLibraryForm
        library={{ ...library, ...overrides }}
        onCancel={onCancel}
        onSaved={onSaved}
      />
    </QueryClientProvider>,
  );
  return { onCancel, onSaved, invalidateSpy, queryClient };
}

function nameInput() {
  return screen.getByLabelText(/nome da biblioteca/i) as HTMLInputElement;
}

function titleInput(index: number) {
  return screen.getByLabelText(
    `Nome do arquivo ${index + 1}`,
  ) as HTMLInputElement;
}

function contentInput(index: number) {
  return screen.getByLabelText(
    `Conteúdo do arquivo ${index + 1}`,
  ) as HTMLTextAreaElement;
}

// os arquivos chegam por uma query própria: espera a lista aparecer
async function waitForSnippets() {
  await screen.findByRole("button", { name: /adicionar arquivo/i });
}

const savedSnippets: LibrarySnippet[] = [
  {
    id: "snippet-1",
    title: "drizzle.config.ts",
    content: "export default defineConfig({});",
    position: 0,
  },
  {
    id: "snippet-2",
    title: "src/db/index.ts",
    content: "export const db = drizzle(url);",
    position: 1,
  },
];

const SNIPPET =
  'import { drizzle } from "drizzle-orm/node-postgres";\n\nexport const db = drizzle(url);';

describe("EditLibraryForm", () => {
  beforeEach(() => {
    vi.mocked(updateLibrary).mockReset();
    vi.mocked(getCategories).mockReset();
    vi.mocked(getCategories).mockResolvedValue(categories);
    vi.mocked(listLibraryTags).mockReset();
    vi.mocked(listLibraryTags).mockResolvedValue([]);
    vi.mocked(addTagToLibrary).mockReset();
    vi.mocked(getLibrarySnippets).mockReset();
    vi.mocked(getLibrarySnippets).mockResolvedValue([]);
    vi.mocked(replaceLibrarySnippets).mockReset();
  });

  it("mostra o título, deixa claro que edita o catálogo e vem pré-preenchido", async () => {
    renderForm();

    expect(
      screen.getByRole("heading", { name: "Editar biblioteca" }),
    ).not.toBeNull();
    expect(
      screen.getByText(/vale pra todos os projetos que usam a biblioteca/i),
    ).not.toBeNull();
    expect(nameInput().value).toBe("drizzle-orm");
    expect(
      (screen.getByLabelText(/^notas$/i) as HTMLTextAreaElement).value,
    ).toBe("ORM leve");
    const category = screen.getByRole("combobox", {
      name: /categoria no catálogo/i,
    });
    await waitFor(() => {
      expect(category.textContent).toMatch(/ORM/);
    });
  });

  it("avisa que ainda não dá pra remover a categoria nem apagar as notas", () => {
    renderForm();

    expect(
      screen.getByText(
        /ainda não dá pra remover a categoria nem apagar as notas/i,
      ),
    ).not.toBeNull();
  });

  it("nome vazio mostra erro de validação e não chama a API", async () => {
    const user = userEvent.setup();
    renderForm();

    await user.clear(nameInput());
    await user.click(screen.getByRole("button", { name: /salvar/i }));

    expect(await screen.findByText("Nome é obrigatório")).not.toBeNull();
    expect(updateLibrary).not.toHaveBeenCalled();
  });

  it("Salvar envia as mudanças, invalida catálogo/detalhe/projetos e avisa com a biblioteca atualizada", async () => {
    const updated = { ...library, name: "drizzle", categoryId: "category-2" };
    vi.mocked(updateLibrary).mockResolvedValue(updated);
    const user = userEvent.setup();
    const { onSaved, invalidateSpy } = renderForm();

    await user.clear(nameInput());
    await user.type(nameInput(), "drizzle");
    await user.click(
      screen.getByRole("combobox", { name: /categoria no catálogo/i }),
    );
    await user.click(await screen.findByRole("option", { name: "Validação" }));
    await user.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => {
      expect(updateLibrary).toHaveBeenCalledWith("library-1", {
        name: "drizzle",
        categoryId: "category-2",
        notes: "ORM leve",
      });
    });
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith(updated);
    });
    for (const queryKey of [
      ["library", "library-1"],
      ["libraries-catalog"],
      ["project-libraries"],
      ["library-projects", "library-1"],
    ]) {
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey });
    }
  });

  it("Salvar mantém o bloco package do detalhe no cache (a resposta do PATCH não traz o vínculo)", async () => {
    const pkg = {
      ecosystem: "npm",
      name: "drizzle-orm",
      latestVersion: "0.45.2",
      deprecated: null,
      description: null,
      license: null,
      homepageUrl: null,
      repositoryUrl: null,
      checkedAt: null,
    };
    vi.mocked(updateLibrary).mockResolvedValue({ ...library, name: "drizzle" });
    const user = userEvent.setup();
    const { queryClient, onSaved } = renderForm();
    queryClient.setQueryData(["library", "library-1"], {
      ...library,
      package: pkg,
    });

    await user.clear(nameInput());
    await user.type(nameInput(), "drizzle");
    await user.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => {
      expect(onSaved).toHaveBeenCalled();
    });
    expect(queryClient.getQueryData(["library", "library-1"])).toMatchObject({
      name: "drizzle",
      package: pkg,
    });
  });

  it("notas apagadas não são enviadas (a API ainda não aceita limpar)", async () => {
    vi.mocked(updateLibrary).mockResolvedValue(library);
    const user = userEvent.setup();
    renderForm();

    await user.clear(screen.getByLabelText(/^notas$/i));
    await user.click(screen.getByRole("button", { name: /salvar/i }));

    await waitFor(() => {
      expect(updateLibrary).toHaveBeenCalledWith("library-1", {
        name: "drizzle-orm",
        categoryId: "category-1",
      });
    });
  });

  describe("arquivos de configuração", () => {
    it("vem com os arquivos salvos, na ordem", async () => {
      vi.mocked(getLibrarySnippets).mockResolvedValue(savedSnippets);
      renderForm();
      await waitForSnippets();

      expect(screen.getByText("Configuração")).not.toBeNull();
      expect(titleInput(0).value).toBe("drizzle.config.ts");
      expect(contentInput(0).value).toBe("export default defineConfig({});");
      expect(titleInput(1).value).toBe("src/db/index.ts");
      expect(contentInput(1).value).toBe("export const db = drizzle(url);");
      // o textarea antigo de configuração básica sai do form
      expect(screen.queryByLabelText(/configuração básica/i)).toBeNull();
    });

    it("sem arquivos salvos, a lista começa vazia", async () => {
      renderForm();
      await waitForSnippets();

      expect(screen.queryByLabelText("Nome do arquivo 1")).toBeNull();
    });

    it("adicionar um arquivo e salvar: PATCH da biblioteca e depois PUT da lista (título com trim, conteúdo como digitado)", async () => {
      const saved = [
        {
          id: "snippet-1",
          title: "drizzle.config.ts",
          content: "  dialect: 'postgresql',\n",
          position: 0,
        },
      ];
      vi.mocked(updateLibrary).mockResolvedValue(library);
      vi.mocked(replaceLibrarySnippets).mockResolvedValue(saved);
      const user = userEvent.setup();
      const { onSaved, queryClient } = renderForm();
      await waitForSnippets();

      await user.click(
        screen.getByRole("button", { name: /adicionar arquivo/i }),
      );
      await user.type(titleInput(0), "  drizzle.config.ts ");
      await user.click(contentInput(0));
      await user.paste("  dialect: 'postgresql',\n");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => {
        expect(onSaved).toHaveBeenCalledWith(library);
      });
      expect(updateLibrary).toHaveBeenCalledWith("library-1", {
        name: "drizzle-orm",
        categoryId: "category-1",
        notes: "ORM leve",
      });
      expect(replaceLibrarySnippets).toHaveBeenCalledWith("library-1", [
        { title: "drizzle.config.ts", content: "  dialect: 'postgresql',\n" },
      ]);
      expect(vi.mocked(updateLibrary).mock.invocationCallOrder[0]).toBeLessThan(
        vi.mocked(replaceLibrarySnippets).mock.invocationCallOrder[0],
      );
      expect(
        queryClient.getQueryData(["library-snippets", "library-1"]),
      ).toEqual(saved);
    });

    it("remover um arquivo e salvar envia a lista sem ele", async () => {
      vi.mocked(getLibrarySnippets).mockResolvedValue(savedSnippets);
      vi.mocked(updateLibrary).mockResolvedValue(library);
      vi.mocked(replaceLibrarySnippets).mockResolvedValue([]);
      const user = userEvent.setup();
      renderForm();
      await waitForSnippets();

      await user.click(
        screen.getByRole("button", { name: "Remover arquivo 1" }),
      );
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => {
        expect(replaceLibrarySnippets).toHaveBeenCalledWith("library-1", [
          {
            title: "src/db/index.ts",
            content: "export const db = drizzle(url);",
          },
        ]);
      });
    });

    it("arquivos sem mudança: não chama o PUT", async () => {
      vi.mocked(getLibrarySnippets).mockResolvedValue(savedSnippets);
      vi.mocked(updateLibrary).mockResolvedValue(library);
      const user = userEvent.setup();
      const { onSaved } = renderForm();
      await waitForSnippets();

      await user.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => {
        expect(onSaved).toHaveBeenCalled();
      });
      expect(replaceLibrarySnippets).not.toHaveBeenCalled();
    });

    it("título vazio mostra erro e não chama a API", async () => {
      const user = userEvent.setup();
      renderForm();
      await waitForSnippets();

      await user.click(
        screen.getByRole("button", { name: /adicionar arquivo/i }),
      );
      await user.click(contentInput(0));
      await user.paste("const x = 1;");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect(await screen.findByText("Dê um nome ao arquivo")).not.toBeNull();
      expect(updateLibrary).not.toHaveBeenCalled();
      expect(replaceLibrarySnippets).not.toHaveBeenCalled();
    });

    it("título repetido (sem diferenciar maiúsculas) mostra erro e não chama a API", async () => {
      vi.mocked(getLibrarySnippets).mockResolvedValue([savedSnippets[0]]);
      const user = userEvent.setup();
      renderForm();
      await waitForSnippets();

      await user.click(
        screen.getByRole("button", { name: /adicionar arquivo/i }),
      );
      await user.type(titleInput(1), "Drizzle.Config.ts");
      await user.click(contentInput(1));
      await user.paste("x");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect(
        await screen.findByText("Já existe um arquivo com esse nome"),
      ).not.toBeNull();
      expect(updateLibrary).not.toHaveBeenCalled();
    });

    it("conteúdo só com espaços mostra erro e não chama a API", async () => {
      const user = userEvent.setup();
      renderForm();
      await waitForSnippets();

      await user.click(
        screen.getByRole("button", { name: /adicionar arquivo/i }),
      );
      await user.type(titleInput(0), ".env");
      await user.click(contentInput(0));
      await user.paste("   \n ");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect(
        await screen.findByText("O conteúdo do arquivo não pode ficar vazio"),
      ).not.toBeNull();
      expect(updateLibrary).not.toHaveBeenCalled();
    });

    it("conteúdo acima de 10.000 caracteres mostra erro e não chama a API", async () => {
      const user = userEvent.setup();
      renderForm();
      await waitForSnippets();

      await user.click(
        screen.getByRole("button", { name: /adicionar arquivo/i }),
      );
      await user.type(titleInput(0), ".env");
      await user.click(contentInput(0));
      await user.paste("x".repeat(10_001));
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect(
        await screen.findByText(
          "O conteúdo do arquivo deve ter no máximo 10.000 caracteres",
        ),
      ).not.toBeNull();
      expect(updateLibrary).not.toHaveBeenCalled();
    });

    it("com 10 arquivos, 'Adicionar arquivo' fica desabilitado", async () => {
      vi.mocked(getLibrarySnippets).mockResolvedValue(
        Array.from({ length: 10 }, (_, index) => ({
          id: `snippet-${index}`,
          title: `arquivo-${index}.ts`,
          content: "x",
          position: index,
        })),
      );
      renderForm();
      await waitForSnippets();

      expect(
        (
          screen.getByRole("button", {
            name: /adicionar arquivo/i,
          }) as HTMLButtonElement
        ).disabled,
      ).toBe(true);
    });

    it("PUT falhando depois do PATCH avisa que a biblioteca foi salva e os arquivos não, e não sai do formulário", async () => {
      vi.mocked(updateLibrary).mockResolvedValue(library);
      vi.mocked(replaceLibrarySnippets).mockRejectedValue(
        new ReplaceLibrarySnippetsError(
          "Títulos de arquivo não podem se repetir",
        ),
      );
      const user = userEvent.setup();
      const { onSaved } = renderForm();
      await waitForSnippets();

      await user.click(
        screen.getByRole("button", { name: /adicionar arquivo/i }),
      );
      await user.type(titleInput(0), ".env");
      await user.click(contentInput(0));
      await user.paste("DB_URL=");
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      expect((await screen.findByRole("alert")).textContent).toBe(
        "Biblioteca salva, mas os arquivos de configuração não: Títulos de arquivo não podem se repetir",
      );
      expect(onSaved).not.toHaveBeenCalled();
    });

    it("se a busca dos arquivos falha, mostra o erro e Salvar não mexe nos arquivos", async () => {
      vi.mocked(getLibrarySnippets).mockRejectedValue(
        new GetLibrarySnippetsError("Falha ao buscar os arquivos"),
      );
      vi.mocked(updateLibrary).mockResolvedValue(library);
      const user = userEvent.setup();
      const { onSaved } = renderForm({ configSnippet: SNIPPET });

      expect(
        await screen.findByText("Falha ao buscar os arquivos"),
      ).not.toBeNull();
      await user.click(screen.getByRole("button", { name: /salvar/i }));

      await waitFor(() => {
        expect(onSaved).toHaveBeenCalled();
      });
      expect(replaceLibrarySnippets).not.toHaveBeenCalled();
      // o snippet antigo não é limpo sem ter sido migrado
      expect(updateLibrary).toHaveBeenCalledTimes(1);
      expect(vi.mocked(updateLibrary).mock.calls[0][1]).not.toHaveProperty(
        "configSnippet",
      );
    });

    describe("transição do snippet antigo (configSnippet)", () => {
      it("sem arquivos e com configSnippet, a lista começa com o arquivo 'Configuração'", async () => {
        renderForm({ configSnippet: SNIPPET });
        await waitForSnippets();

        expect(titleInput(0).value).toBe("Configuração");
        expect(contentInput(0).value).toBe(SNIPPET);
      });

      it("salvar migra: PUT com o arquivo e depois PATCH limpando configSnippet", async () => {
        const cleared = { ...library, configSnippet: null };
        vi.mocked(updateLibrary)
          .mockResolvedValueOnce({ ...library, configSnippet: SNIPPET })
          .mockResolvedValueOnce(cleared);
        vi.mocked(replaceLibrarySnippets).mockResolvedValue([
          { id: "s-1", title: "Configuração", content: SNIPPET, position: 0 },
        ]);
        const user = userEvent.setup();
        const { onSaved } = renderForm({ configSnippet: SNIPPET });
        await waitForSnippets();

        await user.click(screen.getByRole("button", { name: /salvar/i }));

        await waitFor(() => {
          expect(onSaved).toHaveBeenCalledWith(cleared);
        });
        expect(vi.mocked(updateLibrary).mock.calls[0][1]).not.toHaveProperty(
          "configSnippet",
        );
        expect(replaceLibrarySnippets).toHaveBeenCalledWith("library-1", [
          { title: "Configuração", content: SNIPPET },
        ]);
        expect(updateLibrary).toHaveBeenLastCalledWith("library-1", {
          configSnippet: null,
        });
        expect(
          vi.mocked(replaceLibrarySnippets).mock.invocationCallOrder[0],
        ).toBeLessThan(vi.mocked(updateLibrary).mock.invocationCallOrder[1]);
      });

      it("remover o arquivo migrado e salvar só limpa configSnippet (sem PUT)", async () => {
        vi.mocked(updateLibrary).mockResolvedValue(library);
        const user = userEvent.setup();
        renderForm({ configSnippet: SNIPPET });
        await waitForSnippets();

        await user.click(
          screen.getByRole("button", { name: "Remover arquivo 1" }),
        );
        await user.click(screen.getByRole("button", { name: /salvar/i }));

        await waitFor(() => {
          expect(updateLibrary).toHaveBeenLastCalledWith("library-1", {
            configSnippet: null,
          });
        });
        expect(replaceLibrarySnippets).not.toHaveBeenCalled();
      });

      it("com arquivos já salvos, configSnippet não entra na lista nem é limpo", async () => {
        vi.mocked(getLibrarySnippets).mockResolvedValue(savedSnippets);
        vi.mocked(updateLibrary).mockResolvedValue(library);
        const user = userEvent.setup();
        const { onSaved } = renderForm({ configSnippet: SNIPPET });
        await waitForSnippets();

        expect(titleInput(0).value).toBe("drizzle.config.ts");
        await user.click(screen.getByRole("button", { name: /salvar/i }));

        await waitFor(() => {
          expect(onSaved).toHaveBeenCalled();
        });
        expect(updateLibrary).toHaveBeenCalledTimes(1);
      });

      it("PUT falhando não limpa configSnippet", async () => {
        vi.mocked(updateLibrary).mockResolvedValue(library);
        vi.mocked(replaceLibrarySnippets).mockRejectedValue(
          new ReplaceLibrarySnippetsError("erro"),
        );
        const user = userEvent.setup();
        renderForm({ configSnippet: SNIPPET });
        await waitForSnippets();

        await user.click(screen.getByRole("button", { name: /salvar/i }));

        expect(await screen.findByRole("alert")).not.toBeNull();
        expect(updateLibrary).toHaveBeenCalledTimes(1);
      });
    });
  });

  it("mostra a mensagem da API quando a atualização falha (ex: nome repetido) e não sai do formulário", async () => {
    vi.mocked(updateLibrary).mockRejectedValue(
      new UpdateLibraryError('Já existe uma biblioteca com o nome "zod"'),
    );
    const user = userEvent.setup();
    const { onSaved } = renderForm();

    await user.clear(nameInput());
    await user.type(nameInput(), "zod");
    await user.click(screen.getByRole("button", { name: /salvar/i }));

    expect(
      await screen.findByText('Já existe uma biblioteca com o nome "zod"'),
    ).not.toBeNull();
    expect(onSaved).not.toHaveBeenCalled();
  });

  it("Cancelar descarta e avisa, sem chamar a API", async () => {
    const user = userEvent.setup();
    const { onCancel } = renderForm();

    await user.type(nameInput(), "-x");
    await user.click(screen.getByRole("button", { name: /cancelar/i }));

    expect(onCancel).toHaveBeenCalledOnce();
    expect(updateLibrary).not.toHaveBeenCalled();
  });

  describe("tags", () => {
    it("mostra as tags da biblioteca", async () => {
      vi.mocked(listLibraryTags).mockResolvedValue([
        { id: "tag-1", name: "react", createdAt: "2026-09-05T00:00:00.000Z" },
      ]);
      renderForm();

      expect(await screen.findByText("react")).not.toBeNull();
      expect(listLibraryTags).toHaveBeenCalledWith("library-1");
    });

    it("'+ tag' grava a tag na hora (sem esperar o Salvar) e atualiza a lista", async () => {
      vi.mocked(addTagToLibrary).mockResolvedValue({
        id: "tag-1",
        name: "typescript",
        createdAt: "2026-09-05T00:00:00.000Z",
      });
      const user = userEvent.setup();
      const { invalidateSpy } = renderForm();

      await user.click(screen.getByRole("button", { name: "+ tag" }));
      await user.type(screen.getByLabelText(/nova tag/i), "typescript{Enter}");

      await waitFor(() => {
        expect(addTagToLibrary).toHaveBeenCalledWith("library-1", "typescript");
      });
      await waitFor(() => {
        expect(invalidateSpy).toHaveBeenCalledWith({
          queryKey: ["library-tags", "library-1"],
        });
      });
      expect(updateLibrary).not.toHaveBeenCalled();
    });

    it("mostra a mensagem da API quando adicionar a tag falha", async () => {
      vi.mocked(addTagToLibrary).mockRejectedValue(
        new AddTagToLibraryError(
          'A tag "react" já está associada a essa biblioteca',
        ),
      );
      const user = userEvent.setup();
      renderForm();

      await user.click(screen.getByRole("button", { name: "+ tag" }));
      await user.type(screen.getByLabelText(/nova tag/i), "react{Enter}");

      expect(
        await screen.findByText(
          'A tag "react" já está associada a essa biblioteca',
        ),
      ).not.toBeNull();
    });
  });
});
