import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { NpmPackageSearch } from "./npm-package-search";
import {
  searchNpmPackages,
  SearchNpmPackagesError,
  type NpmPackageSearchResult,
} from "../lib/api/packages";

vi.mock("../lib/api/packages", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/packages")>(
    "../lib/api/packages",
  );
  return { ...actual, searchNpmPackages: vi.fn() };
});

const drizzleOrm: NpmPackageSearchResult = {
  name: "drizzle-orm",
  version: "0.44.2",
  description: "Drizzle ORM is a lightweight TypeScript ORM",
};
const drizzleKit: NpmPackageSearchResult = {
  name: "drizzle-kit",
  version: "0.31.4",
  description: "Drizzle Kit is a CLI migrator tool for Drizzle ORM",
};
const drizzleSeed: NpmPackageSearchResult = {
  name: "drizzle-seed",
  version: "0.3.1",
  description: null,
};

function renderSearch({
  selected = null as NpmPackageSearchResult | null,
  onSelect = vi.fn(),
  onClear = vi.fn(),
  onSubmit = vi.fn((event: { preventDefault: () => void }) =>
    event.preventDefault(),
  ),
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      {/* no drawer a busca vive dentro do <form> de criação */}
      <form onSubmit={onSubmit}>
        <NpmPackageSearch
          selected={selected}
          onSelect={onSelect}
          onClear={onClear}
        />
      </form>
    </QueryClientProvider>,
  );
  return {
    onSelect,
    onClear,
    onSubmit,
    input: screen.getByLabelText(/buscar no npm/i),
  };
}

describe("NpmPackageSearch", () => {
  beforeEach(() => {
    vi.mocked(searchNpmPackages).mockReset();
    vi.mocked(searchNpmPackages).mockResolvedValue([
      drizzleOrm,
      drizzleKit,
      drizzleSeed,
    ]);
  });

  it("mostra o campo 'Buscar no npm' sem consultar nada antes de digitar", () => {
    renderSearch();

    expect(screen.getByLabelText(/buscar no npm/i)).not.toBeNull();
    expect(searchNpmPackages).not.toHaveBeenCalled();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("com menos de 2 caracteres não busca nem mostra 'buscando...'", async () => {
    const { input } = renderSearch();

    fireEvent.change(input, { target: { value: "d" } });

    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(searchNpmPackages).not.toHaveBeenCalled();
    expect(screen.queryByText("buscando...")).toBeNull();
  });

  it("consulta o npm com o termo (com trim) só depois do debounce, uma vez só", async () => {
    const { input } = renderSearch();

    fireEvent.change(input, { target: { value: "dr" } });
    fireEvent.change(input, { target: { value: "driz" } });
    fireEvent.change(input, { target: { value: " drizzle " } });

    expect(searchNpmPackages).not.toHaveBeenCalled();
    expect(screen.getByText("buscando...")).not.toBeNull();

    await screen.findByRole("option", { name: /drizzle-orm/ });
    expect(searchNpmPackages).toHaveBeenCalledTimes(1);
    expect(searchNpmPackages).toHaveBeenCalledWith("drizzle");
  });

  it("lista os pacotes com nome, versão e descrição; sem descrição, só nome e versão", async () => {
    const { input } = renderSearch();

    fireEvent.change(input, { target: { value: "drizzle" } });

    const listbox = await screen.findByRole("listbox", {
      name: /pacotes do npm/i,
    });
    expect(screen.getAllByRole("option")).toHaveLength(3);
    const first = screen.getByRole("option", { name: /drizzle-orm/ });
    expect(first.textContent).toContain("v0.44.2");
    expect(first.textContent).toContain(
      "Drizzle ORM is a lightweight TypeScript ORM",
    );
    const seed = screen.getByRole("option", { name: /drizzle-seed/ });
    expect(seed.textContent).toContain("v0.3.1");
    expect(seed.textContent).not.toMatch(/descrição/i);
    expect(listbox).not.toBeNull();
  });

  it("clicar num pacote chama onSelect com ele", async () => {
    const { input, onSelect } = renderSearch();

    fireEvent.change(input, { target: { value: "drizzle" } });
    fireEvent.click(await screen.findByRole("option", { name: /drizzle-kit/ }));

    expect(onSelect).toHaveBeenCalledWith(drizzleKit);
  });

  it("marca o pacote escolhido e mostra 'Será vinculada ao npm' com o botão de desfazer", async () => {
    const { input, onClear } = renderSearch({ selected: drizzleOrm });

    expect(screen.getByText(/será vinculada ao npm/i)).not.toBeNull();
    expect(screen.getByText("drizzle-orm")).not.toBeNull();

    fireEvent.change(input, { target: { value: "drizzle" } });
    const option = await screen.findByRole("option", { name: /drizzle-orm/ });
    expect(option.getAttribute("aria-selected")).toBe("true");
    expect(
      screen
        .getByRole("option", { name: /drizzle-kit/ })
        .getAttribute("aria-selected"),
    ).toBe("false");

    fireEvent.click(
      screen.getByRole("button", {
        name: /não vincular ao npm \(drizzle-orm\)/i,
      }),
    );
    expect(onClear).toHaveBeenCalled();
  });

  it("sem pacote escolhido, não mostra o indicador de vínculo", () => {
    renderSearch();

    expect(screen.queryByText(/será vinculada ao npm/i)).toBeNull();
  });

  it("anuncia quando nenhum pacote é encontrado", async () => {
    vi.mocked(searchNpmPackages).mockResolvedValue([]);
    const { input } = renderSearch();

    fireEvent.change(input, { target: { value: "zzzz-nada" } });

    expect(
      await screen.findByText("Nenhum pacote encontrado no npm."),
    ).not.toBeNull();
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("mostra a mensagem quando o npm não responde", async () => {
    vi.mocked(searchNpmPackages).mockRejectedValue(
      new SearchNpmPackagesError("npm fora"),
    );
    const { input } = renderSearch();

    fireEvent.change(input, { target: { value: "drizzle" } });

    expect(
      await screen.findByText(/não foi possível consultar o npm agora/i),
    ).not.toBeNull();
  });

  it("é operável pelo teclado: ↓ foca o primeiro pacote, ↓ o próximo e Enter escolhe", async () => {
    const { input, onSelect } = renderSearch();

    fireEvent.change(input, { target: { value: "drizzle" } });
    const first = await screen.findByRole("option", { name: /drizzle-orm/ });

    fireEvent.keyDown(input, { key: "ArrowDown" });
    expect(document.activeElement).toBe(first);

    fireEvent.keyDown(first, { key: "ArrowDown" });
    const second = screen.getByRole("option", { name: /drizzle-kit/ });
    expect(document.activeElement).toBe(second);

    fireEvent.keyDown(second, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledWith(drizzleKit);
  });

  it("Enter no campo de busca não submete o formulário em volta", async () => {
    const { input, onSubmit } = renderSearch();

    fireEvent.change(input, { target: { value: "drizzle" } });
    // fireEvent devolve false quando o handler chamou preventDefault
    const notPrevented = fireEvent.keyDown(input, { key: "Enter" });

    expect(notPrevented).toBe(false);
    await waitFor(() => expect(searchNpmPackages).toHaveBeenCalled());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("liga o campo à lista de resultados quando há resultados", async () => {
    const { input } = renderSearch();

    expect(input.getAttribute("aria-expanded")).toBe("false");

    fireEvent.change(input, { target: { value: "drizzle" } });
    const listbox = await screen.findByRole("listbox");

    expect(input.getAttribute("aria-expanded")).toBe("true");
    expect(input.getAttribute("aria-controls")).toBe(listbox.id);
  });
});

describe("NpmPackageSearch — uso fora do drawer de criação (pacotes complementares)", () => {
  beforeEach(() => {
    vi.mocked(searchNpmPackages).mockReset();
    vi.mocked(searchNpmPackages).mockResolvedValue([
      drizzleOrm,
      drizzleKit,
      drizzleSeed,
    ]);
  });

  function renderStandalone(
    props: Partial<Parameters<typeof NpmPackageSearch>[0]> = {},
  ) {
    const onSelect = vi.fn();
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <NpmPackageSearch
          label="Adicionar pacote do npm"
          hint={null}
          onSelect={onSelect}
          {...props}
        />
      </QueryClientProvider>,
    );
    return {
      onSelect,
      input: screen.getByLabelText("Adicionar pacote do npm") as HTMLInputElement,
    };
  }

  it("usa o rótulo informado e, com hint null, não mostra a dica do drawer de criação", () => {
    renderStandalone();

    expect(screen.queryByLabelText(/buscar no npm/i)).toBeNull();
    expect(screen.queryByText(/já é criada vinculada ao npm/i)).toBeNull();
    expect(screen.queryByText(/será vinculada ao npm/i)).toBeNull();
  });

  it("não oferece os pacotes de excludeNames", async () => {
    const { input } = renderStandalone({
      excludeNames: ["drizzle-orm", "drizzle-seed"],
    });

    fireEvent.change(input, { target: { value: "drizzle" } });

    await screen.findByRole("option", { name: /drizzle-kit/ });
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  it("com todos os resultados excluídos, diz que não há outro pacote", async () => {
    const { input } = renderStandalone({
      excludeNames: ["drizzle-orm", "drizzle-kit", "drizzle-seed"],
    });

    fireEvent.change(input, { target: { value: "drizzle" } });

    expect(
      await screen.findByText("Nenhum pacote encontrado no npm."),
    ).not.toBeNull();
  });

  it("clearOnSelect limpa a busca depois de escolher", async () => {
    const { input, onSelect } = renderStandalone({ clearOnSelect: true });

    fireEvent.change(input, { target: { value: "drizzle" } });
    fireEvent.click(await screen.findByRole("option", { name: /drizzle-kit/ }));

    expect(onSelect).toHaveBeenCalledWith(drizzleKit);
    expect(input.value).toBe("");
    await waitFor(() => {
      expect(screen.queryByRole("listbox")).toBeNull();
    });
  });

  it("mostra a mensagem de npm fora informada", async () => {
    vi.mocked(searchNpmPackages).mockRejectedValue(
      new SearchNpmPackagesError("npm fora"),
    );
    const { input } = renderStandalone({
      unavailableMessage: "Não foi possível consultar o npm agora. Tente de novo.",
    });

    fireEvent.change(input, { target: { value: "drizzle" } });

    expect(
      await screen.findByText(
        "Não foi possível consultar o npm agora. Tente de novo.",
      ),
    ).not.toBeNull();
  });
});
