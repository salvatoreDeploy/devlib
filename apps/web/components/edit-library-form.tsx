"use client";

import { useEffect, useRef, type ElementType } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Controller, FormProvider, useForm } from "react-hook-form";
import { Check } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SheetBody } from "@/components/ui/sheet";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { TagInput } from "@/components/tag-input";
import { LibrarySnippetsFields } from "@/components/library-snippets-fields";
import { LibraryCompanionPackagesFields } from "@/components/library-companion-packages-fields";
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
import {
  replaceLibraryCompanionPackages,
  ReplaceLibraryCompanionPackagesError,
} from "../lib/api/companion-packages";
import { companionPackagesChanged } from "../lib/library-companion-packages-form";
import { getCategories } from "../lib/api/categories";
import {
  addTagToLibrary,
  AddTagToLibraryError,
  listLibraryTags,
} from "../lib/api/tags";
import {
  getLibrarySnippets,
  GetLibrarySnippetsError,
  librarySnippetsQueryKey,
  replaceLibrarySnippets,
  ReplaceLibrarySnippetsError,
} from "../lib/api/snippets";
import {
  librarySnippetsSchema,
  snippetsChanged,
} from "../lib/library-snippets-form";

// Edição da biblioteca NO CATÁLOGO (vale pra todos os projetos), aberta no
// próprio drawer "Detalhe da biblioteca" — substitui /libraries/[id]/edit.
// A categoria/versão de uma lib DENTRO de um projeto é o drawer "Editar no
// projeto", não este.

const editLibraryFormSchema = z.object({
  name: z.string().trim().min(1, "Nome é obrigatório"),
  categoryId: z.string().optional(),
  notes: z.string().optional(),
  snippets: librarySnippetsSchema,
  // vêm da busca no npm e dos peers (nomes já válidos e sem repetir)
  companionPackages: z.array(
    z.object({ packageName: z.string(), dev: z.boolean() }),
  ),
});

// PATCH deu certo e algum PUT (arquivos/complementares) não: o form continua
// aberto, e Salvar de novo repete as chamadas sem problema. Uma linha por
// falha — os dois PUT são tentados de forma independente
class PartiallySavedError extends Error {
  constructor(readonly lines: string[]) {
    super(lines.join(" "));
  }
}

function apiMessage(error: unknown, ...known: (new () => Error)[]) {
  return known.some((type) => error instanceof type)
    ? (error as Error).message
    : "tente novamente.";
}

type EditLibraryFormValues = z.infer<typeof editLibraryFormSchema>;

type EditLibraryFormProps = {
  // detalhe (GET /libraries/:id): traz o vínculo npm e os complementares
  library: LibraryDetail;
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

  const form = useForm<EditLibraryFormValues>({
    resolver: zodResolver(editLibraryFormSchema),
    defaultValues: {
      name: library.name,
      categoryId: library.categoryId ?? "",
      notes: library.notes ?? "",
      snippets: [],
      companionPackages: library.companionPackages ?? [],
    },
  });
  const {
    register,
    control,
    handleSubmit,
    setValue,
    formState: { errors },
  } = form;

  // arquivos vêm de uma query própria (normalmente já no cache, vinda do
  // detalhe): a lista é preenchida uma vez, quando chegam
  const snippetsQuery = useQuery({
    queryKey: librarySnippetsQueryKey(library.id),
    queryFn: () => getLibrarySnippets(library.id),
    retry: false,
  });
  const snippetsInitialized = useRef(false);

  useEffect(() => {
    if (snippetsInitialized.current || !snippetsQuery.data) return;
    snippetsInitialized.current = true;
    setValue(
      "snippets",
      snippetsQuery.data.map(({ title, content }) => ({ title, content })),
    );
  }, [snippetsQuery.data, setValue]);

  // o PATCH não devolve o bloco package: mescla pra não sumir com o
  // vínculo do detalhe até o refetch
  function applyUpdatedLibrary(updated: Library) {
    queryClient.setQueryData<LibraryDetail>(["library", library.id], (old) =>
      old
        ? { ...old, ...updated }
        : { ...updated, package: null, companionPackages: [] },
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
      const updated = await updateLibrary(library.id, {
        name: data.name,
        ...(data.categoryId ? { categoryId: data.categoryId } : {}),
        ...(data.notes?.trim() ? { notes: data.notes } : {}),
      });
      applyUpdatedLibrary(updated);

      const failures: string[] = [];

      // arquivos não carregados (busca falhou): não mexe em nada deles
      const savedSnippets = snippetsQuery.data;
      if (
        savedSnippets &&
        snippetsInitialized.current &&
        snippetsChanged(savedSnippets, data.snippets)
      ) {
        try {
          const saved = await replaceLibrarySnippets(library.id, data.snippets);
          queryClient.setQueryData(librarySnippetsQueryKey(library.id), saved);
        } catch (error) {
          failures.push(
            `Biblioteca salva, mas os arquivos de configuração não: ${apiMessage(
              error,
              ReplaceLibrarySnippetsError,
            )}`,
          );
        }
      }

      // só com vínculo npm (a API responde 409 sem)
      if (
        library.package?.ecosystem === "npm" &&
        companionPackagesChanged(
          library.companionPackages ?? [],
          data.companionPackages,
        )
      ) {
        try {
          const saved = await replaceLibraryCompanionPackages(
            library.id,
            data.companionPackages,
          );
          queryClient.setQueryData<LibraryDetail>(
            ["library", library.id],
            (old) => (old ? { ...old, companionPackages: saved } : old),
          );
        } catch (error) {
          failures.push(
            `Biblioteca salva, mas os pacotes complementares não: ${apiMessage(
              error,
              ReplaceLibraryCompanionPackagesError,
            )}`,
          );
        }
      }

      if (failures.length > 0) {
        throw new PartiallySavedError(failures);
      }

      return updated;
    },
    onSuccess: (updated) => onSaved(updated),
  });

  return (
    <FormProvider {...form}>
      <form
        className="flex min-h-0 flex-1 flex-col gap-4.5"
        noValidate
        onSubmit={handleSubmit((data) => mutation.mutate(data))}
      >
        <div className="flex flex-col gap-1.5">
          <Title className="text-[19px] font-bold tracking-[-0.015em] text-foreground">
            Editar biblioteca
          </Title>
          <p className="text-[13px] leading-[1.6] text-muted-foreground">
            Edita {library.name} no catálogo: vale pra todos os projetos que
            usam a biblioteca.
          </p>
        </div>

        <SheetBody>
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
              Ainda não dá pra remover a categoria nem apagar as notas — só
              trocar.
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

            {snippetsQuery.data && <LibrarySnippetsFields />}
          </div>

          {/* complementares são do npm: a API recusa com vínculo PyPI */}
          {library.package?.ecosystem === "npm" && (
            <div className="flex flex-col gap-[7px]">
              <Label className="text-[12.5px] font-medium text-secondary-foreground">
                Pacotes complementares
              </Label>
              <LibraryCompanionPackagesFields
                linkedPackageName={library.package.name}
                peerDependencies={library.package.peerDependencies ?? null}
              />
            </div>
          )}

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
        </SheetBody>

        {mutation.isError && (
          <p role="alert" className="text-xs text-destructive">
            {mutation.error instanceof PartiallySavedError
              ? mutation.error.lines.map((line) => (
                  <span key={line} className="block">
                    {line}
                  </span>
                ))
              : mutation.error instanceof UpdateLibraryError
                ? mutation.error.message
                : "Não foi possível atualizar a biblioteca. Tente novamente."}
          </p>
        )}

        <div className="flex items-center justify-end gap-2.25 pt-0.5">
          <Button type="button" variant="outline" onClick={onCancel}>
            Cancelar
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            <Check />
            {mutation.isPending ? "salvando..." : "Salvar"}
          </Button>
        </div>
      </form>
    </FormProvider>
  );
}
