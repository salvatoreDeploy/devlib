import type { OutdatedProject } from "./api/libraries";
import type {
  LibraryStatus,
  RefreshFailureReason,
  RefreshProjectLibrariesReport,
} from "./api/projects";

// Textos do status real das bibliotecas (Sprint 6): badge, tooltips da aba do
// projeto e da Home, e o resumo do "Verificar versões".

const LABELS: Record<LibraryStatus, string> = {
  up_to_date: "Atualizada",
  outdated: "Desatualizada",
  deprecated: "Depreciada",
};

// ordem dos cards de resumo e do filtro da Home
export const LIBRARY_STATUSES: readonly LibraryStatus[] = [
  "up_to_date",
  "outdated",
  "deprecated",
];

// sem citar o registry: as listagens não dizem se o pacote é do npm ou do PyPI
const DEPRECATED = "Pacote depreciado";

const REASONS: Record<RefreshFailureReason, string> = {
  notFound: "pacote não encontrado",
  unavailable: "registry indisponível",
  invalidName: "nome de pacote inválido",
  unlinked: "desvinculada durante a verificação",
};

export function statusLabel(status: LibraryStatus): string {
  return LABELS[status];
}

export function statusPluralLabel(status: LibraryStatus): string {
  return `${LABELS[status]}s`;
}

function latest(latestVersion: string | null): string | null {
  return latestVersion ? `mais recente ${latestVersion}` : null;
}

function projectsWithVersion(projects: OutdatedProject[]): string {
  return projects
    .map((project) => `${project.name} (${project.version})`)
    .join(", ");
}

function joinParts(parts: (string | null)[], separator: string) {
  return parts.filter(Boolean).join(separator);
}

// a versão usada aparece ao lado da mais recente pra deixar visível o atraso
// dentro da mesma major (o status só compara majors — docs/DECISIONS.md)
export function projectLibraryStatusTooltip({
  status,
  version,
  latestVersion,
}: {
  status: LibraryStatus | null;
  version: string | null;
  latestVersion: string | null;
}): string | null {
  if (!status) {
    return null;
  }
  const versions = joinParts(
    [version ? `usada ${version}` : null, latest(latestVersion)],
    " · ",
  );
  if (status === "deprecated") {
    return joinParts([DEPRECATED, versions], " — ");
  }
  return versions || null;
}

export function catalogStatusTooltip({
  status,
  latestVersion,
  outdatedProjects,
}: {
  status: LibraryStatus | null;
  latestVersion: string | null;
  outdatedProjects: OutdatedProject[];
}): string | null {
  switch (status) {
    case null:
      return null;
    case "deprecated":
      return joinParts(
        [
          DEPRECATED,
          outdatedProjects.length > 0
            ? `atrás em ${projectsWithVersion(outdatedProjects)}`
            : null,
        ],
        " · ",
      );
    case "outdated":
      return joinParts(
        [
          `Desatualizada em ${projectsWithVersion(outdatedProjects)}`,
          latest(latestVersion),
        ],
        " — ",
      );
    case "up_to_date":
      return joinParts(
        ["Atualizada nos seus projetos", latest(latestVersion)],
        " — ",
      );
  }
}

export function refreshReportMessages(report: RefreshProjectLibrariesReport): {
  summary: string;
  failures: string | null;
} {
  if (report.items.length === 0) {
    return {
      summary: "Nenhuma biblioteca vinculada a um pacote neste projeto.",
      failures: null,
    };
  }

  const { refreshed } = report.summary;
  const summary =
    refreshed === 1
      ? "1 biblioteca verificada agora"
      : `${refreshed} bibliotecas verificadas agora`;

  const failed = report.items.filter((item) => item.status === "failed");
  if (failed.length === 0) {
    return { summary, failures: null };
  }

  const list = failed
    .map((item) =>
      item.reason ? `${item.name} (${REASONS[item.reason]})` : item.name,
    )
    .join(", ");
  return {
    summary,
    failures: `${failed.length} ${failed.length === 1 ? "falhou" : "falharam"}: ${list}`,
  };
}
