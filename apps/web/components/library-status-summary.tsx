"use client";

import type { LibraryStatus } from "../lib/api/projects";
import type { StatusCounts } from "../lib/api/libraries";
import { LIBRARY_STATUSES, statusPluralLabel } from "../lib/library-status";
import { cn } from "@/lib/utils";

// Cards de resumo por status da Home (docs/FRONTEND.md): contagem do usuário
// (não reage aos outros filtros) e atalho do filtro "Status" da barra — clicar
// filtra, clicar no ativo limpa.

type LibraryStatusSummaryProps = {
  counts: StatusCounts;
  value: LibraryStatus | null;
  onChange: (status: LibraryStatus | null) => void;
};

export function LibraryStatusSummary({
  counts,
  value,
  onChange,
}: LibraryStatusSummaryProps) {
  // "0 / 0 / 0" pareceria que está tudo verificado; com um status ativo os
  // cards ficam, pra dar pra limpar por aqui também
  if (!value && LIBRARY_STATUSES.every((status) => counts[status] === 0)) {
    return null;
  }

  return (
    <div
      role="group"
      aria-label="Bibliotecas por status"
      className="grid grid-cols-3 gap-2.5"
    >
      {LIBRARY_STATUSES.map((status) => {
        const active = status === value;
        return (
          <button
            key={status}
            type="button"
            aria-label={`${statusPluralLabel(status)}: ${counts[status]}`}
            aria-pressed={active}
            disabled={counts[status] === 0 && !active}
            onClick={() => onChange(active ? null : status)}
            className={cn(
              "flex flex-col gap-1 rounded-[11px] border p-3 text-left outline-none focus-visible:border-primary disabled:pointer-events-none disabled:opacity-50",
              active
                ? "border-checkbox-border bg-chip-alt"
                : "border-border bg-card hover:border-checkbox-border",
            )}
          >
            <span className="text-[12.5px] text-text-faint">
              {statusPluralLabel(status)}
            </span>
            <span className="text-[20px] font-bold text-foreground">
              {counts[status]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
