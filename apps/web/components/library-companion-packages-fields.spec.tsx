import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { FormProvider, useForm } from "react-hook-form";
import { LibraryCompanionPackagesFields } from "./library-companion-packages-fields";
import {
  searchNpmPackages,
  type NpmPackageSearchResult,
} from "../lib/api/packages";
import type {
  LibraryCompanionPackage,
  LibraryPeerDependency,
} from "../lib/api/libraries";

vi.mock("../lib/api/packages", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/packages")>(
    "../lib/api/packages",
  );
  return { ...actual, searchNpmPackages: vi.fn() };
});

const results: NpmPackageSearchResult[] = [
  { name: "drizzle-orm", version: "0.45.2", description: null },
  { name: "drizzle-kit", version: "0.31.4", description: null },
  { name: "pg", version: "8.16.0", description: null },
];

function Harness({
  initial,
  peers,
}: {
  initial: LibraryCompanionPackage[];
  peers: LibraryPeerDependency[] | null;
}) {
  const form = useForm<{ companionPackages: LibraryCompanionPackage[] }>({
    defaultValues: { companionPackages: initial },
  });
  return (
    <FormProvider {...form}>
      <form>
        <LibraryCompanionPackagesFields
          linkedPackageName="drizzle-orm"
          peerDependencies={peers}
        />
        <output data-testid="values">
          {JSON.stringify(form.watch("companionPackages"))}
        </output>
      </form>
    </FormProvider>
  );
}

function renderFields({
  initial = [] as LibraryCompanionPackage[],
  peers = [] as LibraryPeerDependency[] | null,
} = {}) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <Harness initial={initial} peers={peers} />
    </QueryClientProvider>,
  );
}

function values(): LibraryCompanionPackage[] {
  return JSON.parse(screen.getByTestId("values").textContent ?? "[]");
}

function searchInput() {
  return screen.getByLabelText(/adicionar pacote do npm/i) as HTMLInputElement;
}

describe("LibraryCompanionPackagesFields", () => {
  beforeEach(() => {
    vi.mocked(searchNpmPackages).mockReset();
    vi.mocked(searchNpmPackages).mockResolvedValue(results);
  });

  it("lista os pacotes salvos com o marcador dev ligado/desligado", () => {
    renderFields({
      initial: [
        { packageName: "pg", dev: false },
        { packageName: "drizzle-kit", dev: true },
      ],
    });

    const list = screen.getByRole("list", { name: /pacotes complementares/i });
    const items = within(list).getAllByRole("listitem");
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining("pg"),
      expect.stringContaining("drizzle-kit"),
    ]);
    expect(
      screen
        .getByRole("button", { name: "Instalar pg como dev" })
        .getAttribute("aria-pressed"),
    ).toBe("false");
    expect(
      screen
        .getByRole("button", { name: "Instalar drizzle-kit como dev" })
        .getAttribute("aria-pressed"),
    ).toBe("true");
  });

  it("sem pacotes, não mostra a lista", () => {
    renderFields();

    expect(
      screen.queryByRole("list", { name: /pacotes complementares/i }),
    ).toBeNull();
  });

  it("o marcador dev liga e desliga", () => {
    renderFields({ initial: [{ packageName: "pg", dev: false }] });

    fireEvent.click(
      screen.getByRole("button", { name: "Instalar pg como dev" }),
    );
    expect(values()).toEqual([{ packageName: "pg", dev: true }]);

    fireEvent.click(
      screen.getByRole("button", { name: "Instalar pg como dev" }),
    );
    expect(values()).toEqual([{ packageName: "pg", dev: false }]);
  });

  it("remover tira o pacote da lista", () => {
    renderFields({
      initial: [
        { packageName: "pg", dev: false },
        { packageName: "drizzle-kit", dev: true },
      ],
    });

    fireEvent.click(screen.getByRole("button", { name: "Remover pg" }));

    expect(values()).toEqual([{ packageName: "drizzle-kit", dev: true }]);
  });

  it("escolher um pacote na busca adiciona como produção, no fim, e limpa a busca", async () => {
    renderFields({ initial: [{ packageName: "drizzle-kit", dev: true }] });

    fireEvent.change(searchInput(), { target: { value: "pg" } });
    fireEvent.click(await screen.findByRole("option", { name: /^pg/ }));

    expect(values()).toEqual([
      { packageName: "drizzle-kit", dev: true },
      { packageName: "pg", dev: false },
    ]);
    expect(searchInput().value).toBe("");
  });

  it("a busca não oferece o pacote vinculado nem os que já estão na lista", async () => {
    renderFields({ initial: [{ packageName: "drizzle-kit", dev: true }] });

    fireEvent.change(searchInput(), { target: { value: "drizzle" } });

    await screen.findByRole("option", { name: /^pg/ });
    expect(screen.getAllByRole("option")).toHaveLength(1);
  });

  it("mostra os peers sugeridos que ainda não estão na lista, com 'opcional' marcado", () => {
    renderFields({
      initial: [{ packageName: "pg", dev: false }],
      peers: [
        { packageName: "pg", versionRange: ">=8", optional: true },
        { packageName: "postgres", versionRange: ">=3", optional: true },
        { packageName: "react", versionRange: "^19", optional: false },
      ],
    });

    expect(
      screen.queryByRole("button", { name: /adicionar peer pg/i }),
    ).toBeNull();
    expect(
      screen.getByRole("button", { name: "Adicionar peer postgres (opcional)" }),
    ).not.toBeNull();
    expect(
      screen.getByRole("button", { name: "Adicionar peer react" }),
    ).not.toBeNull();
  });

  it("um clique no peer o adiciona como produção e ele sai das sugestões", () => {
    renderFields({
      peers: [{ packageName: "postgres", versionRange: ">=3", optional: true }],
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Adicionar peer postgres (opcional)" }),
    );

    expect(values()).toEqual([{ packageName: "postgres", dev: false }]);
    expect(
      screen.queryByRole("button", { name: /adicionar peer postgres/i }),
    ).toBeNull();
  });

  it("sem peers pendentes, não mostra a linha de sugestões", () => {
    renderFields({ peers: [] });

    expect(screen.queryByText(/peers:/i)).toBeNull();
  });

  it("peers nunca verificados: avisa pra verificar o pacote", () => {
    renderFields({ peers: null });

    expect(
      screen.getByText("Verifique o pacote pra ver os peers sugeridos."),
    ).not.toBeNull();
  });

  it("com 20 pacotes, esconde a busca e as sugestões e avisa o limite", () => {
    renderFields({
      initial: Array.from({ length: 20 }, (_, index) => ({
        packageName: `pacote-${index}`,
        dev: false,
      })),
      peers: [{ packageName: "react", versionRange: "^19", optional: false }],
    });

    expect(screen.queryByLabelText(/adicionar pacote do npm/i)).toBeNull();
    expect(
      screen.queryByRole("button", { name: /adicionar peer react/i }),
    ).toBeNull();
    expect(
      screen.getByText("Limite de 20 pacotes complementares."),
    ).not.toBeNull();
  });
});
