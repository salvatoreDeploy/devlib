import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import AdminArticlesPage from "./page";
import {
  getAdminArticles,
  GetAdminArticlesError,
  type AdminArticleListItem,
} from "../../../lib/api/admin-articles";

const navigation = await vi.hoisted(async () => {
  const { createNavigationMock } = await import("@/test/next-navigation-mock");
  return createNavigationMock({ pathname: "/admin/articles" });
});
vi.mock("next/navigation", () => navigation.factory());

vi.mock("../../../lib/api/admin-articles", async () => {
  const actual = await vi.importActual<
    typeof import("../../../lib/api/admin-articles")
  >("../../../lib/api/admin-articles");
  return { ...actual, getAdminArticles: vi.fn() };
});

const draft: AdminArticleListItem = {
  id: "article-1",
  title: "Como revisar libs desatualizadas",
  slug: "como-revisar-libs-desatualizadas",
  summary: "",
  category: "guides",
  status: "draft",
  publishedAt: null,
  createdAt: "2026-09-01T12:00:00.000Z",
  updatedAt: "2026-09-03T12:00:00.000Z",
  author: { id: "user-1", name: "Ana Ribeiro", email: "ana@example.com" },
};

const published: AdminArticleListItem = {
  ...draft,
  id: "article-2",
  title: "Prisma, Drizzle ou SQL direto",
  slug: "prisma-drizzle-ou-sql-direto",
  category: "decisions",
  status: "published",
  publishedAt: "2026-08-20T12:00:00.000Z",
  updatedAt: "2026-08-20T12:00:00.000Z",
  author: { id: "user-2", name: null, email: "lia@example.com" },
};

function mockPage(
  items: AdminArticleListItem[],
  total = items.length,
  page = 1,
) {
  vi.mocked(getAdminArticles).mockResolvedValue({
    items,
    total,
    page,
    pageSize: 10,
  });
}

function renderPage() {
  const queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <AdminArticlesPage />
    </QueryClientProvider>,
  );
}

describe("AdminArticlesPage", () => {
  beforeEach(() => {
    navigation.reset();
    vi.mocked(getAdminArticles).mockReset();
  });

  it("mostra título, endereço, categoria, status, autor e data de cada artigo", async () => {
    mockPage([draft, published]);
    renderPage();

    const first = (await screen.findByText(draft.title)).closest("tr")!;
    for (const text of [
      draft.slug,
      "Guias práticos",
      "Rascunho",
      "Ana Ribeiro",
      "3 set 2026",
    ]) {
      expect(within(first).getByText(text)).not.toBeNull();
    }

    const second = screen.getByText(published.title).closest("tr")!;
    expect(within(second).getByText("Decisões técnicas")).not.toBeNull();
    expect(within(second).getByText("Publicado")).not.toBeNull();
  });

  it("autor sem nome aparece pelo e-mail", async () => {
    mockPage([published]);
    renderPage();

    expect(await screen.findByText("lia@example.com")).not.toBeNull();
  });

  it("lê busca, status e página da URL", async () => {
    navigation.setQuery("q=orm&status=draft&page=2");
    mockPage([draft], 11, 2);
    renderPage();

    await screen.findByText(draft.title);
    expect(getAdminArticles).toHaveBeenCalledWith({
      q: "orm",
      status: "draft",
      page: 2,
    });
    expect(screen.getByText("Mostrando 11–11 de 11 artigos")).not.toBeNull();
  });

  it("filtrar volta pra primeira página, com replace", async () => {
    const user = userEvent.setup();
    navigation.setQuery("page=2");
    mockPage([draft], 11, 2);
    renderPage();
    await screen.findByText(draft.title);

    await user.click(screen.getByRole("button", { name: "Status" }));
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Publicado" }),
    );

    await waitFor(() => expect(navigation.getQuery()).toBe("status=published"));
    expect(navigation.replaceMock).toHaveBeenCalled();
    expect(getAdminArticles).toHaveBeenLastCalledWith({
      status: "published",
      page: 1,
    });
  });

  it("trocar de página usa push, pro Voltar do navegador funcionar", async () => {
    const user = userEvent.setup();
    mockPage([draft], 11);
    renderPage();
    await screen.findByText(draft.title);

    await user.click(screen.getByRole("button", { name: "Próxima página" }));

    expect(navigation.pushMock).toHaveBeenCalled();
    expect(navigation.getQuery()).toBe("page=2");
  });

  it("sem nenhum artigo, explica como começa, sem busca nem tabela", async () => {
    mockPage([]);
    renderPage();

    expect(
      await screen.findByText("Você ainda não escreveu nenhum artigo."),
    ).not.toBeNull();
    expect(screen.queryByRole("searchbox")).toBeNull();
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("filtro sem resultado mantém a barra e deixa limpar", async () => {
    const user = userEvent.setup();
    navigation.setQuery("q=nada");
    mockPage([]);
    renderPage();

    const message = await screen.findByText("Nenhum artigo com esses filtros.");
    expect(screen.getByRole("searchbox")).not.toBeNull();

    await user.click(
      within(message.parentElement!).getByRole("button", {
        name: "Limpar filtros",
      }),
    );
    expect(navigation.getQuery()).toBe("");
  });

  it("mostra a mensagem da API quando a busca falha", async () => {
    vi.mocked(getAdminArticles).mockRejectedValue(
      new GetAdminArticlesError("Acesso negado"),
    );
    renderPage();

    expect((await screen.findByRole("alert")).textContent).toBe(
      "Acesso negado",
    );
  });

  it("não oferece criar nem abrir artigo enquanto o editor não existe", async () => {
    mockPage([draft]);
    renderPage();
    await screen.findByText(draft.title);

    expect(screen.queryByText("Novo artigo")).toBeNull();
    expect(screen.queryByRole("link", { name: draft.title })).toBeNull();
  });
});
