"use client";

import { useQuery } from "@tanstack/react-query";
import { CodeBlock } from "@/components/code-block";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  getLibrarySnippets,
  GetLibrarySnippetsError,
  librarySnippetsQueryKey,
} from "../lib/api/snippets";

type LibrarySnippetsViewProps = {
  libraryId: string;
  // configSnippet antigo: só aparece enquanto a biblioteca não tem arquivos
  // (até a migration que copia a coluna pra library_snippets e a remove)
  legacySnippet: string | null;
};

// Seção "Configuração" do detalhe: um arquivo por aba (título em mono),
// CodeBlock com copiar do arquivo aberto
export function LibrarySnippetsView({
  libraryId,
  legacySnippet,
}: LibrarySnippetsViewProps) {
  const snippetsQuery = useQuery({
    queryKey: librarySnippetsQueryKey(libraryId),
    queryFn: () => getLibrarySnippets(libraryId),
    retry: false,
  });

  const files =
    snippetsQuery.data && snippetsQuery.data.length === 0 && legacySnippet
      ? [{ id: "legacy", title: "Configuração", content: legacySnippet }]
      : (snippetsQuery.data ?? []);

  return (
    <div className="flex flex-col gap-[7px]">
      <h3 className="text-[12.5px] font-medium text-secondary-foreground">
        Configuração
      </h3>

      {snippetsQuery.isLoading && (
        <p className="text-[13px] text-muted-foreground">carregando...</p>
      )}

      {snippetsQuery.isError && (
        <p className="text-[13px] text-destructive">
          {snippetsQuery.error instanceof GetLibrarySnippetsError
            ? snippetsQuery.error.message
            : "Não foi possível carregar os arquivos de configuração."}
        </p>
      )}

      {snippetsQuery.data && files.length === 0 && (
        <p className="text-[13px] text-muted-foreground">
          Nenhuma configuração.
        </p>
      )}

      {files.length > 0 && (
        <Tabs defaultValue={files[0].id} className="flex flex-col gap-[7px]">
          {/* muitos arquivos: a fileira de abas rola na horizontal */}
          <TabsList className="gap-1.5 overflow-x-auto">
            {files.map((file) => (
              <TabsTrigger
                key={file.id}
                value={file.id}
                className="shrink-0 border-border px-2.5 py-1 font-mono text-[12px] font-normal whitespace-nowrap"
              >
                {file.title}
              </TabsTrigger>
            ))}
          </TabsList>
          {files.map((file) => (
            <TabsContent key={file.id} value={file.id}>
              <CodeBlock
                code={file.content}
                copyLabel={`Copiar ${file.title}`}
              />
            </TabsContent>
          ))}
        </Tabs>
      )}
    </div>
  );
}
