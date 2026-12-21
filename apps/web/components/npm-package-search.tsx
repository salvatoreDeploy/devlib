"use client";

import {
  useEffect,
  useId,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Link2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  searchNpmPackages,
  type NpmPackageSearchResult,
} from "../lib/api/packages";

// abaixo disso o npm devolve resultados aleatórios — nem consulta
const MIN_SEARCH_LENGTH = 2;
// mesma espera da busca no catálogo: só consulta quando a digitação para
const SEARCH_DEBOUNCE_MS = 300;

const CREATE_HINT =
  "Escolher um pacote preenche o nome e sugere a descrição como nota. A biblioteca já é criada vinculada ao npm.";
const CREATE_UNAVAILABLE =
  "Não foi possível consultar o npm agora. Tente de novo ou preencha os campos à mão.";

type NpmPackageSearchProps = {
  onSelect: (pkg: NpmPackageSearchResult) => void;
  // pacote escolhido (drawer de criação, que cria já vinculado a ele) +
  // desfazer; sem eles, não há indicador de vínculo
  selected?: NpmPackageSearchResult | null;
  onClear?: () => void;
  label?: string;
  placeholder?: string;
  // null esconde a dica
  hint?: ReactNode;
  unavailableMessage?: string;
  // pacotes que não podem ser escolhidos (ex: já na lista de complementares)
  excludeNames?: string[];
  // volta o campo pro vazio depois de escolher (adicionar vários)
  clearOnSelect?: boolean;
};

// Busca no npm (padrão "Campo de busca com resultados em dropdown" do
// docs/FRONTEND.md): drawer "Criar biblioteca" (padrões) e lista de pacotes
// complementares do modo edição. Vive dentro de um <form>: Enter nos campos
// não pode submeter o formulário.
export function NpmPackageSearch({
  onSelect: onSelectProp,
  selected = null,
  onClear,
  label = "Buscar no npm",
  placeholder = "nome do pacote",
  hint = CREATE_HINT,
  unavailableMessage = CREATE_UNAVAILABLE,
  excludeNames = [],
  clearOnSelect = false,
}: NpmPackageSearchProps) {
  const [search, setSearch] = useState("");

  function onSelect(pkg: NpmPackageSearchResult) {
    onSelectProp(pkg);
    if (clearOnSelect) setSearch("");
  }
  const term = search.trim();
  const searchable = term.length >= MIN_SEARCH_LENGTH;
  const [debouncedTerm, setDebouncedTerm] = useState("");
  const ids = { input: useId(), listbox: useId(), hint: useId() };

  useEffect(() => {
    if (!searchable) {
      setDebouncedTerm("");
      return;
    }
    const timer = setTimeout(() => setDebouncedTerm(term), SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [term, searchable]);

  const query = useQuery({
    queryKey: ["npm-search", debouncedTerm],
    queryFn: () => searchNpmPackages(debouncedTerm),
    enabled: debouncedTerm !== "",
    // npm fora: a próxima tecla é a nova tentativa, sem esperar retries
    retry: false,
    staleTime: 60_000,
  });

  // resultado só vale pro termo já buscado; enquanto digita/carrega, "buscando..."
  const isSearching = searchable && (term !== debouncedTerm || query.isLoading);
  const results =
    !isSearching && query.data
      ? query.data.filter((pkg) => !excludeNames.includes(pkg.name))
      : [];

  function focusSibling(event: KeyboardEvent<HTMLElement>, offset: number) {
    const options = Array.from(
      event.currentTarget
        .closest('[role="listbox"]')
        ?.querySelectorAll<HTMLElement>('[role="option"]') ?? [],
    );
    options[options.indexOf(event.currentTarget) + offset]?.focus();
  }

  function handleOptionKeyDown(
    event: KeyboardEvent<HTMLLIElement>,
    pkg: NpmPackageSearchResult,
  ) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onSelect(pkg);
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      focusSibling(event, 1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      focusSibling(event, -1);
    }
  }

  function handleSearchKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter") {
      event.preventDefault();
    } else if (event.key === "ArrowDown") {
      event.preventDefault();
      document
        .getElementById(ids.listbox)
        ?.querySelector<HTMLElement>('[role="option"]')
        ?.focus();
    }
  }

  return (
    <div role="search" className="flex flex-col gap-[7px]">
      <Label
        htmlFor={ids.input}
        className="text-[12.5px] font-medium text-secondary-foreground"
      >
        {label}
      </Label>
      <div className="relative">
        <Search
          aria-hidden="true"
          className="absolute top-1/2 left-3 size-[14px] -translate-y-1/2 text-text-faint"
        />
        <Input
          id={ids.input}
          type="search"
          autoComplete="off"
          placeholder={placeholder}
          className="pl-9"
          aria-controls={results.length > 0 ? ids.listbox : undefined}
          aria-expanded={results.length > 0}
          aria-describedby={hint !== null ? ids.hint : undefined}
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          onKeyDown={handleSearchKeyDown}
        />
      </div>

      {searchable && (
        <div className="overflow-hidden rounded-lg border border-border">
          {isSearching ? (
            <p
              role="status"
              className="px-3 py-[9px] text-[13px] text-muted-foreground"
            >
              buscando...
            </p>
          ) : query.isError ? (
            <p
              role="alert"
              className="px-3 py-[9px] text-[13px] text-destructive"
            >
              {unavailableMessage}
            </p>
          ) : results.length > 0 ? (
            <ul id={ids.listbox} role="listbox" aria-label="Pacotes do npm">
              {results.map((pkg) => {
                const isSelected = selected?.name === pkg.name;
                return (
                  <li
                    key={pkg.name}
                    role="option"
                    aria-selected={isSelected}
                    tabIndex={0}
                    onClick={() => onSelect(pkg)}
                    onKeyDown={(event) => handleOptionKeyDown(event, pkg)}
                    className={`flex cursor-pointer flex-col gap-[3px] border-b border-border-faint px-3 py-[9px] outline-none last:border-b-0 hover:bg-surface-raised focus-visible:bg-surface-raised focus-visible:ring-1 focus-visible:ring-ring ${isSelected ? "bg-surface-raised" : ""}`}
                  >
                    <span className="flex items-center justify-between gap-3">
                      <span className="flex min-w-0 items-center gap-2">
                        {isSelected && (
                          <Check
                            aria-hidden="true"
                            className="size-[13px] shrink-0 text-foreground"
                          />
                        )}
                        <span
                          className={`truncate text-[13px] ${isSelected ? "font-medium text-foreground" : "text-muted-foreground"}`}
                        >
                          {pkg.name}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-xs text-text-fainter">
                        v{pkg.version}
                      </span>
                    </span>
                    {pkg.description && (
                      <span className="truncate text-xs text-text-faint">
                        {pkg.description}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p
              role="status"
              className="px-3 py-[9px] text-[13px] text-muted-foreground"
            >
              Nenhum pacote encontrado no npm.
            </p>
          )}
        </div>
      )}

      {selected && onClear && (
        <div className="flex items-center justify-between gap-2 rounded-lg border border-border-faint bg-surface-raised px-2.5 py-[7px]">
          <span className="flex min-w-0 items-center gap-[7px] text-[12.5px] text-muted-foreground">
            <Link2 aria-hidden="true" className="size-[13px] shrink-0" />
            Será vinculada ao npm:
            <span className="truncate font-mono text-foreground">
              {selected.name}
            </span>
          </span>
          <button
            type="button"
            aria-label={`Não vincular ao npm (${selected.name})`}
            onClick={onClear}
            className="rounded-sm text-text-faint outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-ring"
          >
            <X aria-hidden="true" className="size-[14px]" />
          </button>
        </div>
      )}

      {hint !== null && (
        <p id={ids.hint} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </div>
  );
}
