"use client";

import { useFieldArray, useFormContext, useWatch } from "react-hook-form";
import { X } from "lucide-react";
import { NpmPackageSearch } from "@/components/npm-package-search";
import { LIBRARY_COMPANION_PACKAGES_MAX_COUNT } from "../lib/api/companion-packages";
import type { LibraryPeerDependency } from "../lib/api/libraries";
import {
  pendingPeerSuggestions,
  type LibraryCompanionPackagesFormValues,
} from "../lib/library-companion-packages-form";

type LibraryCompanionPackagesFieldsProps = {
  // pacote vinculado: não pode virar complementar dele mesmo
  linkedPackageName: string;
  // peers do npm (null = nunca verificado)
  peerDependencies: LibraryPeerDependency[] | null;
};

// Lista editável de pacotes complementares do modo edição (desenhada na
// "Drawer Edit Library Screen — Pacotes complementares"): uma linha por
// pacote (nome mono + pílula "dev" + `x`), busca no npm pra adicionar e os
// peers sugeridos com um clique. Usa o form do pai via <FormProvider>, que
// precisa ter o campo `companionPackages`
export function LibraryCompanionPackagesFields({
  linkedPackageName,
  peerDependencies,
}: LibraryCompanionPackagesFieldsProps) {
  const { control } = useFormContext<LibraryCompanionPackagesFormValues>();
  const { fields, append, remove, update } = useFieldArray({
    control,
    name: "companionPackages",
  });
  const companions = useWatch({ control, name: "companionPackages" }) ?? fields;

  const atLimit = companions.length >= LIBRARY_COMPANION_PACKAGES_MAX_COUNT;
  const suggestions = pendingPeerSuggestions(
    peerDependencies,
    companions,
    linkedPackageName,
  );

  function add(packageName: string) {
    if (
      atLimit ||
      packageName === linkedPackageName ||
      companions.some((companion) => companion.packageName === packageName)
    ) {
      return;
    }
    append({ packageName, dev: false });
  }

  return (
    <>
      {fields.length > 0 && (
        <ul
          aria-label="Pacotes complementares"
          className="flex flex-col overflow-hidden rounded-[8px] border border-border"
        >
          {fields.map((field, index) => {
            const dev = companions[index]?.dev ?? field.dev;
            return (
              <li
                key={field.id}
                className="flex items-center justify-between gap-2 border-b border-border-faint py-[5px] pr-1.5 pl-3 last:border-b-0"
              >
                <span className="truncate font-mono text-[12.5px] text-foreground">
                  {field.packageName}
                </span>
                <span className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    aria-label={`Instalar ${field.packageName} como dev`}
                    aria-pressed={dev}
                    onClick={() => update(index, { packageName: field.packageName, dev: !dev })}
                    className={`rounded-full border px-[9px] py-0.5 font-mono text-[11.5px] outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                      dev
                        ? "border-border-strong bg-chip-alt text-foreground"
                        : "border-border text-text-faint hover:text-foreground"
                    }`}
                  >
                    dev
                  </button>
                  <button
                    type="button"
                    aria-label={`Remover ${field.packageName}`}
                    onClick={() => remove(index)}
                    className="flex size-7 items-center justify-center rounded-[6px] text-text-fainter hover:bg-secondary hover:text-destructive"
                  >
                    <X className="size-3.5" />
                  </button>
                </span>
              </li>
            );
          })}
        </ul>
      )}

      {atLimit ? (
        <p className="text-xs text-text-faint">
          Limite de {LIBRARY_COMPANION_PACKAGES_MAX_COUNT} pacotes
          complementares.
        </p>
      ) : (
        <>
          <NpmPackageSearch
            label="Adicionar pacote do npm"
            placeholder="adicionar pacote do npm"
            hint={null}
            unavailableMessage="Não foi possível consultar o npm agora. Tente de novo."
            excludeNames={[
              linkedPackageName,
              ...companions.map((companion) => companion.packageName),
            ]}
            clearOnSelect
            onSelect={(pkg) => add(pkg.name)}
          />

          {peerDependencies === null ? (
            <p className="text-xs text-text-faint">
              Verifique o pacote pra ver os peers sugeridos.
            </p>
          ) : (
            suggestions.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-text-faint">Peers:</span>
                {suggestions.map((peer) => (
                  <button
                    key={peer.packageName}
                    type="button"
                    aria-label={`Adicionar peer ${peer.packageName}${peer.optional ? " (opcional)" : ""}`}
                    title={`${peer.packageName} ${peer.versionRange}`}
                    onClick={() => add(peer.packageName)}
                    className="inline-flex items-center gap-[5px] rounded-full border border-dashed border-checkbox-border px-[9px] py-[3px] outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <span className="font-mono text-[11.5px] text-muted-foreground">
                      + {peer.packageName}
                    </span>
                    {peer.optional && (
                      <span className="text-[11px] text-text-fainter">
                        opcional
                      </span>
                    )}
                  </button>
                ))}
              </div>
            )
          )}
        </>
      )}

      <p className="text-xs text-text-faint">
        Instalados junto com {linkedPackageName}, na ordem da lista;
        &quot;dev&quot; vai pro npm i -D. Até{" "}
        {LIBRARY_COMPANION_PACKAGES_MAX_COUNT}.
      </p>
    </>
  );
}
