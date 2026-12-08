"use client";

import { Badge, type BadgeProps } from "@/components/ui/badge";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import type { LibraryStatus } from "../lib/api/projects";
import { statusLabel } from "../lib/library-status";

// Badge de status real (docs/FRONTEND.md, "Badges de status"): paleta fixa
// atualizada/desatualizada/depreciada; sem dado, "—". Tooltip opcional com o
// detalhe (versão mais recente, projetos atrás).

const VARIANTS: Record<LibraryStatus, NonNullable<BadgeProps["variant"]>> = {
  up_to_date: "updated",
  outdated: "warning",
  deprecated: "danger",
};

type LibraryStatusBadgeProps = {
  status: LibraryStatus | null;
  tooltip: string | null;
};

export function LibraryStatusBadge({
  status,
  tooltip,
}: LibraryStatusBadgeProps) {
  if (!status) {
    return (
      <span aria-label="Sem status" className="text-[13px] text-text-fainter">
        —
      </span>
    );
  }

  const badge = (
    <Badge variant={VARIANTS[status]} tabIndex={tooltip ? 0 : undefined}>
      {statusLabel(status)}
    </Badge>
  );

  if (!tooltip) {
    return badge;
  }

  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>{badge}</TooltipTrigger>
        <TooltipContent>{tooltip}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
