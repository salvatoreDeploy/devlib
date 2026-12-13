import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LibrarySnippetsView } from "./library-snippets-view";
import {
  getLibrarySnippets,
  GetLibrarySnippetsError,
} from "../lib/api/snippets";

vi.mock("../lib/api/snippets", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/snippets")>(
    "../lib/api/snippets",
  );
  return { ...actual, getLibrarySnippets: vi.fn() };
});

const config = {
  id: "snippet-1",
  title: "drizzle.config.ts",
  content: 'export default defineConfig({\n  dialect: "postgresql",\n});',
  position: 0,
};

const client = {
  id: "snippet-2",
  title: "src/db/index.ts",
  content: 'import { drizzle } from "drizzle-orm";',
  position: 1,
};

function renderView(legacySnippet: string | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <LibrarySnippetsView
        libraryId="library-1"
        legacySnippet={legacySnippet}
      />
    </QueryClientProvider>,
  );
}

function visibleCode(container: HTMLElement) {
  return Array.from(container.querySelectorAll("pre")).map(
    (pre) => pre.textContent,
  );
}

describe("LibrarySnippetsView", () => {
  beforeEach(() => {
    vi.mocked(getLibrarySnippets).mockReset();
  });

  it("mostra 'carregando...' enquanto busca os arquivos", () => {
    vi.mocked(getLibrarySnippets).mockReturnValue(new Promise(() => {}));
    renderView();

    expect(screen.getByText("Configuração")).not.toBeNull();
    expect(screen.getByText("carregando...")).not.toBeNull();
  });

  it("mostra uma aba por arquivo, na ordem, com o primeiro aberto", async () => {
    vi.mocked(getLibrarySnippets).mockResolvedValue([config, client]);
    const { baseElement } = renderView();

    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual([
      "drizzle.config.ts",
      "src/db/index.ts",
    ]);
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(visibleCode(baseElement)).toEqual([config.content]);
  });

  it("trocar de aba mostra o conteúdo do outro arquivo, e copiar copia o arquivo aberto", async () => {
    const user = userEvent.setup();
    vi.mocked(getLibrarySnippets).mockResolvedValue([config, client]);
    const { baseElement } = renderView();

    await user.click(await screen.findByRole("tab", { name: client.title }));

    expect(visibleCode(baseElement)).toEqual([client.content]);
    await user.click(
      screen.getByRole("button", { name: `Copiar ${client.title}` }),
    );
    expect(await navigator.clipboard.readText()).toBe(client.content);
  });

  it("com um arquivo só, mostra a aba mesmo assim (o título fica visível)", async () => {
    vi.mocked(getLibrarySnippets).mockResolvedValue([config]);
    renderView();

    expect(
      await screen.findByRole("tab", { name: "drizzle.config.ts" }),
    ).not.toBeNull();
  });

  it("sem arquivos, mostra 'Nenhuma configuração.'", async () => {
    vi.mocked(getLibrarySnippets).mockResolvedValue([]);
    renderView();

    expect(await screen.findByText("Nenhuma configuração.")).not.toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
  });

  it("sem arquivos mas com o snippet antigo (configSnippet), mostra ele numa aba 'Configuração'", async () => {
    vi.mocked(getLibrarySnippets).mockResolvedValue([]);
    const { baseElement } = renderView("const db = drizzle(pool);");

    expect(
      await screen.findByRole("tab", { name: "Configuração" }),
    ).not.toBeNull();
    expect(visibleCode(baseElement)).toEqual(["const db = drizzle(pool);"]);
  });

  it("com arquivos, ignora o snippet antigo", async () => {
    vi.mocked(getLibrarySnippets).mockResolvedValue([config]);
    renderView("const db = drizzle(pool);");

    const tabs = await screen.findAllByRole("tab");
    expect(tabs.map((tab) => tab.textContent)).toEqual(["drizzle.config.ts"]);
  });

  it("mostra a mensagem da API quando a busca falha", async () => {
    vi.mocked(getLibrarySnippets).mockRejectedValue(
      new GetLibrarySnippetsError("Biblioteca não encontrada"),
    );
    renderView();

    expect(await screen.findByText("Biblioteca não encontrada")).not.toBeNull();
  });
});
