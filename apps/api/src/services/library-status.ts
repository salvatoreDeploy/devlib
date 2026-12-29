import semver from "semver";
import { minimumPythonMajor, pythonMajor } from "./python-version";

export type LibraryStatus = "up_to_date" | "outdated" | "deprecated";

export type AssociationStatusInput = {
  // de onde vem o pacote vinculado: define a sintaxe das versões
  ecosystem: string | null;
  // versão (range) registrada na associação projeto ↔ biblioteca
  version: string | null;
  // metadados do registry guardados na biblioteca (null sem vínculo/verificação)
  latestVersion: string | null;
  deprecated: string | null;
};

// pior primeiro
const SEVERITY: Record<LibraryStatus, number> = {
  deprecated: 3,
  outdated: 2,
  up_to_date: 1,
};

type VersionSyntax = {
  major(version: string): number | null;
  // major da menor versão aceita pelo range
  minimumMajor(range: string): number | null;
};

const SEMVER_SYNTAX: VersionSyntax = {
  major: (version) => semver.parse(version)?.major ?? null,
  minimumMajor(range) {
    // "*" e "" viram >=0.0.0 no semver — não dizem nada sobre a versão usada
    if (range === "" || range === "*") {
      return null;
    }
    try {
      return semver.minVersion(range)?.major ?? null;
    } catch {
      return null;
    }
  },
};

const PYTHON_SYNTAX: VersionSyntax = {
  major: pythonMajor,
  minimumMajor: minimumPythonMajor,
};

// Regras (docs/DECISIONS.md, "Status real das bibliotecas"): sem versão mais
// recente → null; depreciada vence (é do pacote, vale mesmo sem versão no
// projeto); sem versão ou versão não interpretável → null; senão compara só a
// major mínima do range com a major mais recente (0.x incluído)
export function computeAssociationStatus({
  ecosystem,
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

  const syntax = ecosystem === "pypi" ? PYTHON_SYNTAX : SEMVER_SYNTAX;
  const latestMajor = syntax.major(latestVersion);
  const usedMajor = syntax.minimumMajor(version.trim());
  if (latestMajor === null || usedMajor === null) {
    return null;
  }
  return usedMajor < latestMajor ? "outdated" : "up_to_date";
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
