"use client";

import { useFieldArray, useFormContext } from "react-hook-form";
import { Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { LIBRARY_SNIPPETS_MAX_COUNT } from "../lib/api/snippets";
import type { LibrarySnippetsFormValues } from "../lib/library-snippets-form";

type LibrarySnippetsFieldsProps = {
  // drawer de criação: sem arquivos, a seção fica recolhida num "+ Configuração"
  collapsible?: boolean;
};

// Lista editável de arquivos de configuração (nome mono + `x` + textarea mono,
// "Adicionar arquivo" até 10). Usa o form do pai via <FormProvider>, que
// precisa ter o campo `snippets` (ver lib/library-snippets-form.ts)
export function LibrarySnippetsFields({
  collapsible = false,
}: LibrarySnippetsFieldsProps) {
  const {
    control,
    register,
    formState: { errors },
  } = useFormContext<LibrarySnippetsFormValues>();
  const { fields, append, remove } = useFieldArray({
    control,
    name: "snippets",
  });

  if (collapsible && fields.length === 0) {
    return (
      <>
        <button
          type="button"
          onClick={() => append({ title: "", content: "" })}
          className="inline-flex w-fit items-center rounded-full border border-dashed border-checkbox-border px-2.5 py-1 text-xs text-text-faint hover:text-foreground"
        >
          + Configuração
        </button>
        <p className="text-xs text-text-faint">
          Opcional: arquivos de configuração (ex: drizzle.config.ts), salvos
          junto com a biblioteca.
        </p>
      </>
    );
  }

  return (
    <>
      {fields.map((field, index) => {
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
                onClick={() => remove(index)}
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
        disabled={fields.length >= LIBRARY_SNIPPETS_MAX_COUNT}
        onClick={() => append({ title: "", content: "" })}
        className="inline-flex w-fit items-center gap-1.5 rounded-[6px] border border-input px-2.5 py-1.5 text-[12.5px] text-text-faint hover:text-foreground disabled:pointer-events-none disabled:opacity-50"
      >
        <Plus className="size-[13px]" />
        Adicionar arquivo
      </button>

      <p className="text-xs text-text-faint">
        {collapsible
          ? "Um arquivo por bloco, até 10. Remover o último recolhe a seção."
          : "Um arquivo por bloco, até 10. Código guardado como está — indentação e quebras de linha são mantidas."}
      </p>
    </>
  );
}
