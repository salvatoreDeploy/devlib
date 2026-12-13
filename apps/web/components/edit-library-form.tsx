"use client";

import { useEffect, useRef, type ElementType } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, useFieldArray, useForm } from "react-hook-form";
import { Check, Plus, X } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TagInput } from "@/components/tag-input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  updateLibrary,
  UpdateLibraryError,
  type Library,
  type LibraryDetail,
} from "../lib/api/libraries";
import { getCategories } from "../lib/api/categories";
import {
  addTagToLibrary,
  AddTagToLibraryError,
  listLibraryTags,
} from "../lib/api/tags";
import {
  getLibrarySnippets,
  GetLibrarySnippetsError,
  LIBRARY_SNIPPET_CONTENT_MAX_LENGTH,
  LIBRARY_SNIPPET_TITLE_MAX_LENGTH,
  LIBRARY_SNIPPETS_MAX_COUNT,
  librarySnippetsQueryKey,
  replaceLibrarySnippets,
  ReplaceLibrarySnippetsError,
  type LibrarySnippet,
  type LibrarySnippetInput,
} from "../lib/api/snippets";

// Edição da biblioteca NO CATÁLOGO (vale pra todos os projetos), aberta no
// próprio drawer "Detalhe da biblioteca" — substitui /libraries/[id]/edit.
// A categoria/versão de uma lib DENTRO de um projeto é o drawer "Editar no
// projeto", não este.

// mesmas regras do PUT /libraries/:id/snippets
const snippetSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Dê um nome ao arquivo")
    .max(
      LIBRARY_SNIPPET_TITLE_MAX_LENGTH,
      "O nome do arquivo deve ter no máximo 120 caracteres",
    ),
  // sem trim: é código, indentação e quebras de linha importam
  content: z
    .string()
    .max(
      LIBRARY_SNIPPET_CONTENT_MAX_LENGTH,
      "O conteúdo do arquivo deve ter no máximo 10.000 caracteres",
    )
    .refine(
      (content) => content.trim().length > 0,
      "O conteúdo do arquivo não pode ficar vazio",
    ),
});

const editLibraryFormSchema = z.object({
  name: z.string().trim().min(1, "Nome é obrigatório"),
  categoryId: z.string().optional(),
  notes: z.string().optional(),
  snippets: z
    .array(snippetSchema)
    .max(LIBRARY_SNIPPETS_MAX_COUNT, "No máximo 10 arquivos")
    .superRefine((snippets, ctx) => {
      const seen = new Set<string>();
      snippets.forEach((snippet, index) => {
        const key = snippet.title.trim().toLowerCase();
        if (!key) return;
        if (seen.has(key)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: [index, "title"],
            message: "Já existe um arquivo com esse nome",
          });
        }
        seen.add(key);
      });
    }),
});

// PATCH deu certo e o PUT dos arquivos não: o form continua aberto, e
// Salvar de novo repete as duas chamadas sem problema
class SnippetsNotSavedError extends Error {}

function snippetsChanged(
  saved: LibrarySnippet[],
  current: LibrarySnippetInput[],
) {
  return (
    saved.length !== current.length ||
    saved.some(
      (snippet, index) =>
        snippet.title !== current[index].title ||
        snippet.content !== current[index].content,
    )
  );
}

type EditLibraryFormValues = z.infer<typeof editLibraryFormSchema>;

type EditLibraryFormProps = {
  library: Library;
  onCancel: () => void;
  onSaved: (library: Library) => void;
  // dentro de um Sheet, o drawer passa o SheetTitle (o Radix exige um título)
  titleAs?: ElementType;
};

export function EditLibraryForm({
  library,
  onCancel,
  onSaved,
  titleAs: Title = "h2",
}: EditLibraryFormProps) {
  const queryClient = useQueryClient();

  const categoriesQuery = useQuery({
    queryKey: ["categories"],
    queryFn: () => getCategories(),
  });

  const tagsQuery = useQuery({
    queryKey: ["library-tags", library.id],
    queryFn: () => listLibraryTags(library.id),
  });

  // tag grava na hora (POST /libraries/:id/tags), independente do Salvar
  const addTagMutation = useMutation({
    mutationFn: (name: string) => addTagToLibrary(library.id, name),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["library-tags", library.id] });
      // facetas de tag da Home
      queryClient.invalidateQueries({ queryKey: ["libraries-catalog"] });
    },
  });

  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<EditLibraryFormValues>({
    resolver: zodResolver(editLibraryFormSchema),
    defaultValues: {
      name: library.name,
      categoryId: library.categoryId ?? "",
      notes: library.notes ?? "",
      snippets: [],
    },
  });

  const {
    fields: snippetFields,
    append: appendSnippet,
    remove: removeSnippet,
    replace: replaceSnippetFields,
  } = useFieldArray({ control, name: "snippets" });

  // arquivos vêm de uma query própria (normalmente já no cache, vinda do
  // detalhe): a lista é preenchida uma vez, quando chegam
  const snippetsQuery = useQuery({
    queryKey: librarySnippetsQueryKey(library.id),
    queryFn: () => getLibrarySnippets(library.id),
    retry: false,
  });
  const snippetsInitialized = useRef(false);
  // o configSnippet antigo entrou na lista como arquivo "Configuração"
  const legacyPrefilled = useRef(false);

  useEffect(() => {
    if (snippetsInitialized.current || !snippetsQuery.data) return;
    snippetsInitialized.current = true;
    // transição: sem arquivos, o configSnippet antigo vira o primeiro
    // arquivo — ao salvar ele vai pelo PUT e a coluna é limpa
    legacyPrefilled.current =
      snippetsQuery.data.length === 0 && Boolean(library.configSnippet);
    replaceSnippetFields(
      legacyPrefilled.current
        ? [{ title: "Configuração", content: library.configSnippet ?? "" }]
        : snippetsQuery.data.map(({ title, content }) => ({ title, content })),
    );
  }, [snippetsQuery.data, library.configSnippet, replaceSnippetFields]);

  // o PATCH não devolve o bloco package: mescla pra não sumir com o
  // vínculo do detalhe até o refetch
  function applyUpdatedLibrary(updated: Library) {
    queryClient.setQueryData<LibraryDetail>(["library", library.id], (old) =>
      old
        ? { ...old, ...updated }
        : {
            ...updated,
            configSnippet: updated.configSnippet ?? null,
            package: null,
          },
    );
    queryClient.invalidateQueries({ queryKey: ["library", library.id] });
    queryClient.invalidateQueries({ queryKey: ["libraries-catalog"] });
    // o nome aparece nas tabelas de bibliotecas dos projetos
    queryClient.invalidateQueries({ queryKey: ["project-libraries"] });
    queryClient.invalidateQueries({
      queryKey: ["library-projects", library.id],
    });
  }

  const mutation = useMutation({
    // PATCH da biblioteca primeiro (erro mais comum: nome repetido), depois
    // o PUT dos arquivos, só se a lista mudou
    mutationFn: async (data: EditLibraryFormValues) => {
      // a API ainda não aceita null: categoria/notas vazias não são enviadas
      // (o valor antigo fica) — ver aviso no formulário
      let updated = await updateLibrary(library.id, {
        name: data.name,
        ...(data.categoryId ? { categoryId: data.categoryId } : {}),
        ...(data.notes?.trim() ? { notes: data.notes } : {}),
      });
      applyUpdatedLibrary(updated);

      // arquivos não carregados (busca falhou): não mexe em nada deles
      const savedSnippets = snippetsQuery.data;
      if (!savedSnippets || !snippetsInitialized.current) {
        return updated;
      }

      if (snippetsChanged(savedSnippets, data.snippets)) {
        try {
          const saved = await replaceLibrarySnippets(library.id, data.snippets);
          queryClient.setQueryData(librarySnippetsQueryKey(library.id), saved);
        } catch (error) {
          throw new SnippetsNotSavedError(
            `Biblioteca salva, mas os arquivos de configuração não: ${
              error instanceof ReplaceLibrarySnippetsError
                ? error.message
                : "tente novamente."
            }`,
          );
        }
      }

      // transição: o configSnippet antigo só é limpo depois que os arquivos
      // foram salvos (ou removidos de propósito) — nunca antes do PUT, e só
      // se ele entrou na lista (com arquivos já salvos, ele nem aparece)
      if (legacyPrefilled.current && library.configSnippet != null) {
        updated = await updateLibrary(library.id, { configSnippet: null });
        applyUpdatedLibrary(updated);
      }

      return updated;
    },
    onSuccess: (updated) => onSaved(updated),
  });

  return (
    <form
      className="flex h-full flex-col gap-4.5 overflow-y-auto"
      noValidate
      onSubmit={handleSubmit((data) => mutation.mutate(data))}
    >
      <div className="flex flex-col gap-1.5">
        <Title className="text-[19px] font-bold tracking-[-0.015em] text-foreground">
          Editar biblioteca
        </Title>
        <p className="text-[13px] leading-[1.6] text-muted-foreground">
          Edita {library.name} no catálogo: vale pra todos os projetos que usam
          a biblioteca.
        </p>
      </div>

      <div className="flex flex-col gap-[7px]">
        <Label
          htmlFor="edit-library-name"
          className="text-[12.5px] font-medium text-secondary-foreground"
        >
          Nome da biblioteca
        </Label>
        <Input
          id="edit-library-name"
          type="text"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          {...register("name")}
        />
        {errors.name && (
          <p className="text-xs text-destructive">{errors.name.message}</p>
        )}
      </div>

      <div className="flex flex-col gap-[7px]">
        <Label
          htmlFor="edit-library-category"
          className="text-[12.5px] font-medium text-secondary-foreground"
        >
          Categoria no catálogo
        </Label>
        <Controller
          name="categoryId"
          control={control}
          render={({ field }) => (
            <Select
              value={field.value}
              onValueChange={field.onChange}
              disabled={categoriesQuery.isLoading}
            >
              <SelectTrigger
                id="edit-library-category"
                aria-label="Categoria no catálogo"
                className="h-10 rounded-lg border-input bg-surface-input px-3 text-[13.5px] text-foreground"
              >
                <SelectValue placeholder="Sem categoria" />
              </SelectTrigger>
              <SelectContent>
                {/* só globais: biblioteca é catálogo compartilhado */}
                {categoriesQuery.data?.map((category) => (
                  <SelectItem key={category.id} value={category.id}>
                    {category.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        />
      </div>

      <div className="flex flex-col gap-[7px]">
        <Label
          htmlFor="edit-library-notes"
          className="text-[12.5px] font-medium text-secondary-foreground"
        >
          Notas
        </Label>
        <Textarea
          id="edit-library-notes"
          placeholder="pra que serve, quando usar"
          className="h-[76px] resize-none rounded-lg border-input bg-surface-input px-3 py-2 text-[13.5px] text-foreground"
          {...register("notes")}
        />
        <p className="text-xs text-text-faint">
          Ainda não dá pra remover a categoria nem apagar as notas — só trocar.
        </p>
      </div>

      <div className="flex flex-col gap-[7px]">
        <Label className="text-[12.5px] font-medium text-secondary-foreground">
          Configuração
        </Label>

        {snippetsQuery.isLoading && (
          <p className="text-[13px] text-muted-foreground">carregando...</p>
        )}

        {snippetsQuery.isError && (
          <p className="text-xs text-destructive">
            {snippetsQuery.error instanceof GetLibrarySnippetsError
              ? snippetsQuery.error.message
              : "Não foi possível carregar os arquivos de configuração."}
          </p>
        )}

        {snippetsQuery.data && (
          <>
            {snippetFields.map((field, index) => {
              const fieldErrors = errors.snippets?.[index];
              return (
                <div
                  key={field.id}
                  className="flex flex-col gap-1.5 rounded-[8px] border border-border p-2"
                >
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="text"
                      aria-label={`Nome do arquivo ${index + 1}`}
                      placeholder="drizzle.config.ts"
                      autoComplete="off"
                      spellCheck={false}
                      aria-invalid={fieldErrors?.title ? true : undefined}
                      className="h-8 rounded-[6px] px-2.5 font-mono text-[12.5px]"
                      {...register(`snippets.${index}.title`)}
                    />
                    <button
                      type="button"
                      aria-label={`Remover arquivo ${index + 1}`}
                      onClick={() => removeSnippet(index)}
                      className="flex size-7 shrink-0 items-center justify-center rounded-[6px] text-text-fainter hover:bg-secondary hover:text-destructive"
                    >
                      <X className="size-3.5" />
                    </button>
                  </div>
                  {fieldErrors?.title && (
                    <p className="text-xs text-destructive">
                      {fieldErrors.title.message}
                    </p>
                  )}
                  <Textarea
                    aria-label={`Conteúdo do arquivo ${index + 1}`}
                    placeholder="código do arquivo"
                    spellCheck={false}
                    aria-invalid={fieldErrors?.content ? true : undefined}
                    className="h-[132px] resize-y rounded-[6px] border-input bg-surface-input px-2.5 py-2 font-mono text-[12.5px] leading-[1.6] whitespace-pre text-foreground"
                    {...register(`snippets.${index}.content`)}
                  />
                  {fieldErrors?.content && (
                    <p className="text-xs text-destructive">
                      {fieldErrors.content.message}
                    </p>
                  )}
                </div>
              );
            })}

            <button
              type="button"
              disabled={snippetFields.length >= LIBRARY_SNIPPETS_MAX_COUNT}
              onClick={() => appendSnippet({ title: "", content: "" })}
              className="inline-flex w-fit items-center gap-1.5 rounded-[6px] border border-input px-2.5 py-1.5 text-[12.5px] text-text-faint hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
            >
              <Plus className="size-[13px]" />
              Adicionar arquivo
            </button>

            <p className="text-xs text-text-faint">
              Um arquivo por bloco, até 10. Código guardado como está —
              indentação e quebras de linha são mantidas.
            </p>
          </>
        )}
      </div>

      <div className="flex flex-col gap-[7px]">
        <Label className="text-[12.5px] font-medium text-secondary-foreground">
          Tags
        </Label>
        <TagInput
          tags={tagsQuery.data ?? []}
          onAddTag={(name) => addTagMutation.mutate(name)}
          isAdding={addTagMutation.isPending}
          error={
            addTagMutation.isError
              ? addTagMutation.error instanceof AddTagToLibraryError
                ? addTagMutation.error.message
                : "Não foi possível adicionar a tag."
              : null
          }
        />
      </div>

      {mutation.isError && (
        <p role="alert" className="text-xs text-destructive">
          {mutation.error instanceof UpdateLibraryError ||
          mutation.error instanceof SnippetsNotSavedError
            ? mutation.error.message
            : "Não foi possível atualizar a biblioteca. Tente novamente."}
        </p>
      )}

      <div className="mt-auto flex items-center justify-end gap-2.25 pt-0.5">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancelar
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          <Check />
          {mutation.isPending ? "salvando..." : "Salvar"}
        </Button>
      </div>
    </form>
  );
}
