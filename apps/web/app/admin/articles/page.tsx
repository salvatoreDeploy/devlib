"use client";

import { Suspense } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { FilePenLine, SearchX } from "lucide-react";
import { AdminArticlesToolbar } from "@/components/admin-articles-toolbar";
import { ListPagination } from "@/components/list-pagination";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DEFAULT_ADMIN_ARTICLES_FILTERS,
  hasActiveAdminArticlesFilters,
  parseAdminArticlesFilters,
  toAdminArticlesParams,
  toAdminArticlesSearchString,
  type AdminArticlesFilters,
} from "../../../lib/admin-articles-filters";
import {
  getAdminArticles,
  GetAdminArticlesError,
} from "../../../lib/api/admin-articles";
import {
  articleCategoryLabel,
  articleStatusLabel,
  formatArticleDate,
} from "../../../lib/articles";

// useSearchParams numa página estática exige um limite de Suspense no build
// do Next 15
export default function AdminArticlesPage() {
  return (
    <Suspense fallback={null}>
      <AdminArticlesContent />
    </Suspense>
  );
}

function AdminArticlesContent() {
  const router = useRouter();
  const pathname = usePathname();
  // busca, status e página vivem na URL
  const filters = parseAdminArticlesFilters(useSearchParams());
  const params = toAdminArticlesParams(filters);

  function navigate(next: AdminArticlesFilters, mode: "push" | "replace") {
    const search = toAdminArticlesSearchString(next);
    // push só na troca de página (Voltar volta à página anterior)
    router[mode](search ? `${pathname}?${search}` : pathname, {
      scroll: false,
    });
  }

  function clearFilters() {
    navigate(DEFAULT_ADMIN_ARTICLES_FILTERS, "replace");
  }

  const articlesQuery = useQuery({
    queryKey: ["admin-articles", "list", params],
    queryFn: () => getAdminArticles(params),
    retry: false,
    // mantém a página anterior na tela enquanto a próxima carrega
    placeholderData: keepPreviousData,
  });

  const articles = articlesQuery.data;
  const filtering = hasActiveAdminArticlesFilters(filters);
  const isEmpty = articles?.total === 0;

  return (
    <main className="flex flex-col gap-[18px] px-10 pt-8 pb-[60px]">
      <h1 className="text-[21px] font-bold tracking-[-0.015em] text-foreground">
        Artigos
      </h1>

      {/* com filtro, a barra fica mesmo em erro ou sem resultado, pra dar pra
          limpar */}
      {(filtering || (articles && !isEmpty)) && (
        <AdminArticlesToolbar
          filters={filters}
          onChange={(changes) =>
            navigate({ ...filters, ...changes, page: 1 }, "replace")
          }
          onClear={clearFilters}
        />
      )}

      {articlesQuery.isLoading && (
        <p className="text-[13px] text-muted-foreground">carregando...</p>
      )}

      {articlesQuery.isError && (
        <p role="alert" className="text-[13px] text-destructive">
          {articlesQuery.error instanceof GetAdminArticlesError
            ? articlesQuery.error.message
            : "Não foi possível buscar os artigos."}
        </p>
      )}

      {isEmpty && !filtering && (
        <div className="flex flex-col items-center gap-3 rounded-[11px] border border-border bg-card px-[18px] py-[72px] text-center">
          <FilePenLine
            className="size-[22px] text-text-fainter"
            aria-hidden="true"
          />
          <p className="text-[13.5px] font-medium text-secondary-foreground">
            Você ainda não escreveu nenhum artigo.
          </p>
          <p className="text-[12.5px] text-text-faint">
            O artigo começa como rascunho e só aparece no blog quando você
            publicar.
          </p>
        </div>
      )}

      {isEmpty && filtering && (
        <div className="flex flex-col items-center gap-3 rounded-[11px] border border-border bg-card px-[18px] py-12 text-center">
          <SearchX
            className="size-[22px] text-text-fainter"
            aria-hidden="true"
          />
          <p className="text-[13.5px] font-medium text-secondary-foreground">
            Nenhum artigo com esses filtros.
          </p>
          <p className="text-[12.5px] text-text-faint">
            Ajuste a busca ou limpe os filtros.
          </p>
          <Button variant="outline" onClick={clearFilters}>
            Limpar filtros
          </Button>
        </div>
      )}

      {articles && !isEmpty && (
        <div className="overflow-hidden rounded-[11px] border border-border bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Artigo</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Autor</TableHead>
                <TableHead>Atualizado</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {articles.items.map((article) => (
                <TableRow key={article.id}>
                  {/* título vai até 200 caracteres: quebra a linha em vez de
                      alargar a tabela */}
                  <TableCell className="max-w-[420px] whitespace-normal">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-medium break-words">
                        {article.title}
                      </span>
                      <span className="font-mono text-[11.5px] break-all text-text-fainter">
                        {article.slug}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <span className="inline-flex rounded-[6px] border border-input bg-secondary px-[9px] py-[3px] text-[12px] whitespace-nowrap text-muted-foreground">
                      {articleCategoryLabel(article.category)}
                    </span>
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        article.status === "published" ? "updated" : "neutral"
                      }
                    >
                      {articleStatusLabel(article.status)}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {article.author.name || article.author.email}
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-text-faint">
                    {formatArticleDate(article.updatedAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <ListPagination
            page={articles.page}
            pageCount={Math.max(
              1,
              Math.ceil(articles.total / articles.pageSize),
            )}
            start={(articles.page - 1) * articles.pageSize + 1}
            end={
              (articles.page - 1) * articles.pageSize + articles.items.length
            }
            total={articles.total}
            itemLabel="artigos"
            itemLabelSingular="artigo"
            onPageChange={(page) => navigate({ ...filters, page }, "push")}
          />
        </div>
      )}
    </main>
  );
}
