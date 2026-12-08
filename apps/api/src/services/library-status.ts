import semver from "semver";

export type LibraryStatus = "up_to_date" | "outdated" | "deprecated";

export type AssociationStatusInput = {
  // versão (range) registrada na associação projeto ↔ biblioteca
  version: string | null;
  // metadados do npm guardados na biblioteca (null sem vínculo/verificação)
  latestVersion: string | null;
  deprecated: string | null;
};

// pior primeiro
const SEVERITY: Record<LibraryStatus, number> = {
  deprecated: 3,
  outdated: 2,
  up_to_date: 1,
};

function minimumMajor(range: string): number | null {
  try {
    return semver.minVersion(range)?.major ?? null;
  } catch {
    return null;
  }
}

// Regras (docs/DECISIONS.md, "Status real das bibliotecas"): sem versão mais
// recente → null; depreciada vence (é do pacote, vale mesmo sem versão no
// projeto); sem versão ou versão não interpretável → null; senão compara só a
// major mínima do range com a major mais recente (0.x incluído)
export function computeAssociationStatus({
  version,
  latestVersion,
  deprecated,
}: AssociationStatusInput): LibraryStatus | null {
  if (!latestVersion) {
    return null;
  }
  if (deprecated) {
    return "deprecated";
  }
  if (!version) {
    return null;
  }

  const latest = semver.valid(latestVersion);
  // "*" e "" viram >=0.0.0 no semver — não dizem nada sobre a versão usada
  const trimmed = version.trim();
  if (!latest || trimmed === "" || trimmed === "*") {
    return null;
  }

  const major = minimumMajor(trimmed);
  if (major === null) {
    return null;
  }
  return major < semver.major(latest) ? "outdated" : "up_to_date";
}

export function worstStatus(
  statuses: (LibraryStatus | null)[],
): LibraryStatus | null {
  let worst: LibraryStatus | null = null;
  for (const status of statuses) {
    if (status && (!worst || SEVERITY[status] > SEVERITY[worst])) {
      worst = status;
    }
  }
  return worst;
}
