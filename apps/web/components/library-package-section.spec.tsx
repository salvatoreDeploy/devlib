import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { LibraryPackageSection } from "./library-package-section";
import {
  linkLibraryPackage,
  LinkLibraryPackageError,
  refreshLibraryPackage,
  RefreshLibraryPackageError,
  type LibraryDetail,
  type LibraryPackage,
} from "../lib/api/libraries";

vi.mock("../lib/api/libraries", async () => {
  const actual = await vi.importActual<typeof import("../lib/api/libraries")>(
    "../lib/api/libraries",
  );
  return {
    ...actual,
    linkLibraryPackage: vi.fn(),
    refreshLibraryPackage: vi.fn(),
  };
});

const DAY = 24 * 60 * 60 * 1000;

const pkg: LibraryPackage = {
  ecosystem: "npm",
  name: "drizzle-orm",
  latestVersion: "0.45.2",
  deprecated: null,
  description: "ORM",
  license: "Apache-2.0",
  homepageUrl: "https://orm.drizzle.team",
  repositoryUrl: "https://github.com/drizzle-team/drizzle-orm",
  checkedAt: new Date(Date.now() - 3 * DAY).toISOString(),
  peerDependencies: [],
};

const base = {
  id: "library-1",
  name: "drizzle-orm",
  categoryId: null,
  notes: null,
  createdAt: "2026-09-03T00:00:00.000Z",
  updatedAt: "2026-09-03T00:00:00.000Z",
  companionPackages: [],
};

function renderSection(library: LibraryDetail) {
  const queryClient = new QueryClient();
  const invalidateSpy = vi.spyOn(queryClient, "invalidateQueries");
  render(
    <QueryClientProvider client={queryClient}>
      <LibraryPackageSection library={library} />
    </QueryClientProvider>,
  );
  return { queryClient, invalidateSpy };
}

describe("LibraryPackageSection", () => {
  beforeEach(() => {
    vi.mocked(linkLibraryPackage).mockReset();
    vi.mocked(refreshLibraryPackage).mockReset();
  });

  describe("com vínculo", () => {
    it("mostra pacote, versão mais recente, licença, links e quando foi verificado", () => {
      renderSection({ ...base, package: pkg });

      expect(screen.getByText("Pacote npm")).not.toBeNull();
      expect(screen.getByTestId("package-name").textContent).toBe(
        "drizzle-orm",
      );
      expect(screen.getByText("0.45.2")).not.toBeNull();
      expect(screen.getByText("Apache-2.0")).not.toBeNull();
      expect(screen.getByText("verificado 3 dias atrás")).not.toBeNull();

      const docs = screen.getByRole("link", { name: /documentação/i });
      expect(docs.getAttribute("href")).toBe("https://orm.drizzle.team");
      expect(docs.getAttribute("target")).toBe("_blank");
      expect(docs.getAttribute("rel")).toBe("noreferrer");
      expect(
        screen.getByRole("link", { name: /repositório/i }).getAttribute("href"),
      ).toBe("https://github.com/drizzle-team/drizzle-orm");
      expect(screen.queryByText("Depreciada")).toBeNull();
    });

    it("vinculada ao PyPI, o título do bloco é 'Pacote PyPI'", () => {
      renderSection({
        ...base,
        package: { ...pkg, ecosystem: "pypi", name: "django" },
      });

      expect(screen.getByText("Pacote PyPI")).not.toBeNull();
      expect(screen.queryByText("Pacote npm")).toBeNull();
    });

    it("sem licença nem links, não mostra a linha vazia", () => {
      renderSection({
        ...base,
        package: {
          ...pkg,
          license: null,
          homepageUrl: null,
          repositoryUrl: null,
        },
      });

      expect(screen.queryByText(/licença/i)).toBeNull();
      expect(screen.queryByRole("link")).toBeNull();
    });

    it("depreciado mostra o badge e a mensagem do npm", () => {
      renderSection({
        ...base,
        package: { ...pkg, deprecated: "use outra coisa" },
      });

      expect(screen.getByText("Depreciada")).not.toBeNull();
      expect(screen.getByText("use outra coisa")).not.toBeNull();
    });

    it("vinculado e nunca verificado (import) mostra '—' na versão e 'ainda não verificado'", () => {
      renderSection({
        ...base,
        package: {
          ...pkg,
          latestVersion: null,
          license: null,
          homepageUrl: null,
          repositoryUrl: null,
          checkedAt: null,
        },
      });

      expect(screen.getByText("—")).not.toBeNull();
      expect(screen.getByText("ainda não verificado")).not.toBeNull();
      expect(
        screen.getByRole("button", { name: /verificar agora/i }),
      ).not.toBeNull();
    });

    it("'Verificar agora' busca de novo, grava no cache do detalhe e invalida o catálogo", async () => {
      const refreshed = {
        ...base,
        package: { ...pkg, latestVersion: "0.46.0" },
      };
      vi.mocked(refreshLibraryPackage).mockResolvedValue(refreshed);
      const user = userEvent.setup();
      const { queryClient, invalidateSpy } = renderSection({
        ...base,
        package: pkg,
      });

      await user.click(
        screen.getByRole("button", { name: /verificar agora/i }),
      );

      await waitFor(() => {
        expect(queryClient.getQueryData(["library", "library-1"])).toEqual(
          refreshed,
        );
      });
      expect(refreshLibraryPackage).toHaveBeenCalledWith("library-1");
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["libraries-catalog"],
      });
    });

    it("mostra 'verificando...' enquanto a verificação está em andamento", async () => {
      vi.mocked(refreshLibraryPackage).mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      renderSection({ ...base, package: pkg });

      await user.click(
        screen.getByRole("button", { name: /verificar agora/i }),
      );

      const button = await screen.findByRole("button", {
        name: /verificando/i,
      });
      expect((button as HTMLButtonElement).disabled).toBe(true);
    });

    it("mostra a mensagem da API quando a verificação falha", async () => {
      vi.mocked(refreshLibraryPackage).mockRejectedValue(
        new RefreshLibraryPackageError(
          "Não foi possível consultar o npm agora. Tente de novo.",
        ),
      );
      const user = userEvent.setup();
      renderSection({ ...base, package: pkg });

      await user.click(
        screen.getByRole("button", { name: /verificar agora/i }),
      );

      expect(
        await screen.findByText(
          "Não foi possível consultar o npm agora. Tente de novo.",
        ),
      ).not.toBeNull();
    });
  });

  describe("sem vínculo", () => {
    const unlinked = { ...base, name: "tailwind css", package: null };

    function packageInput() {
      return screen.getByLabelText(/nome do pacote/i) as HTMLInputElement;
    }

    it("explica que não está vinculada e sugere o nome da biblioteca no campo", () => {
      renderSection(unlinked);

      expect(screen.getByText(/não vinculada a um pacote/i)).not.toBeNull();
      expect(packageInput().value).toBe("tailwind css");
      expect(
        screen.getByRole("button", { name: /vincular ao npm/i }),
      ).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: /verificar agora/i }),
      ).toBeNull();
    });

    it("'Vincular ao npm' envia o nome (com trim), grava no cache do detalhe e invalida o catálogo", async () => {
      const linked = { ...unlinked, package: { ...pkg, name: "tailwindcss" } };
      vi.mocked(linkLibraryPackage).mockResolvedValue(linked);
      const user = userEvent.setup();
      const { queryClient, invalidateSpy } = renderSection(unlinked);

      await user.clear(packageInput());
      await user.type(packageInput(), "  tailwindcss ");
      await user.click(
        screen.getByRole("button", { name: /vincular ao npm/i }),
      );

      await waitFor(() => {
        expect(linkLibraryPackage).toHaveBeenCalledWith(
          "library-1",
          "tailwindcss",
          "npm",
        );
      });
      await waitFor(() => {
        expect(queryClient.getQueryData(["library", "library-1"])).toEqual(
          linked,
        );
      });
      expect(invalidateSpy).toHaveBeenCalledWith({
        queryKey: ["libraries-catalog"],
      });
    });

    it("oferece npm (padrão) e PyPI, e o botão acompanha a escolha", async () => {
      const user = userEvent.setup();
      renderSection(unlinked);

      expect(screen.getByText("Pacote")).not.toBeNull();
      const npm = screen.getByRole("radio", { name: "npm" });
      const pypi = screen.getByRole("radio", { name: "PyPI" });
      expect((npm as HTMLInputElement).checked).toBe(true);

      await user.click(pypi);

      expect((pypi as HTMLInputElement).checked).toBe(true);
      expect(
        screen.getByRole("button", { name: "Vincular ao PyPI" }),
      ).not.toBeNull();
      expect(
        screen.queryByRole("button", { name: "Vincular ao npm" }),
      ).toBeNull();
      // trocar de registry não mexe no nome digitado
      expect(packageInput().value).toBe("tailwind css");
    });

    it("'Vincular ao PyPI' envia o ecossistema pypi", async () => {
      vi.mocked(linkLibraryPackage).mockResolvedValue({
        ...unlinked,
        package: { ...pkg, ecosystem: "pypi", name: "django" },
      });
      const user = userEvent.setup();
      renderSection(unlinked);

      await user.click(screen.getByRole("radio", { name: "PyPI" }));
      await user.clear(packageInput());
      await user.type(packageInput(), "django");
      await user.click(
        screen.getByRole("button", { name: "Vincular ao PyPI" }),
      );

      await waitFor(() => {
        expect(linkLibraryPackage).toHaveBeenCalledWith(
          "library-1",
          "django",
          "pypi",
        );
      });
    });

    it("trocar de registry limpa o erro da tentativa anterior", async () => {
      vi.mocked(linkLibraryPackage).mockRejectedValue(
        new LinkLibraryPackageError('Pacote "django" não encontrado no npm'),
      );
      const user = userEvent.setup();
      renderSection(unlinked);

      await user.click(screen.getByRole("button", { name: "Vincular ao npm" }));
      await screen.findByText('Pacote "django" não encontrado no npm');
      await user.click(screen.getByRole("radio", { name: "PyPI" }));

      await waitFor(() => {
        expect(
          screen.queryByText('Pacote "django" não encontrado no npm'),
        ).toBeNull();
      });
    });

    it("campo vazio mostra erro de validação e não chama a API", async () => {
      const user = userEvent.setup();
      renderSection(unlinked);

      await user.clear(packageInput());
      await user.click(
        screen.getByRole("button", { name: /vincular ao npm/i }),
      );

      expect(
        await screen.findByText("Informe o nome do pacote"),
      ).not.toBeNull();
      expect(linkLibraryPackage).not.toHaveBeenCalled();
    });

    it("mostra a mensagem da API quando vincular falha (ex: pacote de outra biblioteca)", async () => {
      vi.mocked(linkLibraryPackage).mockRejectedValue(
        new LinkLibraryPackageError(
          'O pacote "tailwindcss" já está vinculado à biblioteca "tailwindcss"',
        ),
      );
      const user = userEvent.setup();
      renderSection(unlinked);

      await user.clear(packageInput());
      await user.type(packageInput(), "tailwindcss");
      await user.click(
        screen.getByRole("button", { name: /vincular ao npm/i }),
      );

      expect(
        await screen.findByText(
          'O pacote "tailwindcss" já está vinculado à biblioteca "tailwindcss"',
        ),
      ).not.toBeNull();
    });

    it("mostra 'vinculando...' enquanto vincula", async () => {
      vi.mocked(linkLibraryPackage).mockReturnValue(new Promise(() => {}));
      const user = userEvent.setup();
      renderSection(unlinked);

      await user.click(
        screen.getByRole("button", { name: /vincular ao npm/i }),
      );

      const button = await screen.findByRole("button", {
        name: /vinculando/i,
      });
      expect((button as HTMLButtonElement).disabled).toBe(true);
    });
  });
});
