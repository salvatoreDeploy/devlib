import type {
  LibrariesRepository,
  LibraryDetailRecord,
  LibraryPackageColumns,
} from "../repositories/libraries.repository";
import type { ProjectLibrariesRepository as ProjectLibrariesDataRepository } from "../repositories/project-libraries.repository";
import type { ProjectRecord } from "../repositories/projects.repository";
import { PG_UNIQUE_VIOLATION, pgErrorCode } from "../repositories/pg-errors";
import { isValidNpmPackageName } from "../providers/npm.provider";
import {
  isValidPypiPackageName,
  normalizePypiPackageName,
} from "../providers/pypi.provider";
import { ProjectNotFoundError } from "./projects.service";

export { ProjectNotFoundError };

// o que a importação lê e grava — tudo isso roda dentro da transação
export type ImportLibrariesRepository = Pick<
  LibrariesRepository,
  | "findLibrariesByNames"
  | "findLibrariesByProjectId"
  | "insertLibrary"
  | "findLibrariesByPackages"
  | "updateLibraryPackage"
> &
  Pick<
    ProjectLibrariesDataRepository,
    "insertProjectLibrary" | "updateProjectLibrary"
  >;

export type ProjectLibrariesImportRepository = ImportLibrariesRepository & {
  findProjectById(id: string): Promise<ProjectRecord | undefined>;
  // fn recebe repositórios ligados à transação; erro dentro de fn = rollback
  transaction<T>(
    fn: (repository: ImportLibrariesRepository) => Promise<T>,
  ): Promise<T>;
};

export class ProjectLibrariesImportConflictError extends Error {
  constructor() {
    super(
      "O catálogo ou o projeto mudou durante a importação — nada foi gravado, tente de novo",
    );
    this.name = "ProjectLibrariesImportConflictError";
  }
}

// registry de onde a lista veio (package.json → npm, requirements.txt → pypi)
export const IMPORT_ECOSYSTEMS = ["npm", "pypi"] as const;
export type ImportEcosystem = (typeof IMPORT_ECOSYSTEMS)[number];

export type ImportAction =
  "create" | "associate" | "updateVersion" | "unchanged";

export type ImportItemInput = {
  name: string;
  version?: string;
};

export type ImportReportItem = {
  // nome do item, como veio na lista
  name: string;
  // nome da biblioteca no catálogo — difere do item quando o pacote já está
  // vinculado a outra ou o nome é de outro ecossistema ("redis (PyPI)")
  libraryName: string;
  // versão informada no item (null quando omitida)
  version: string | null;
  action: ImportAction;
  // null só em "create" no dryRun (a biblioteca ainda não existe)
  libraryId: string | null;
  // versão atual no projeto (null quando não associada ou sem versão)
  previousVersion: string | null;
  // vincula (ou vinculou) a biblioteca ao pacote do item
  linkPackage: boolean;
};

export type ImportSummary = Record<ImportAction, number> & {
  linkPackage: number;
};

export type ImportReport = {
  dryRun: boolean;
  summary: ImportSummary;
  items: ImportReportItem[];
};

export type ImportLibrariesInput = {
  userId: string;
  projectId: string;
  ecosystem: ImportEcosystem;
  // pacotes já únicos (garantido pela validação da rota)
  items: ImportItemInput[];
  dryRun: boolean;
};

// O nome do item é o nome do pacote no registry de onde a lista veio.
type EcosystemRules = {
  // sufixo do nome no catálogo quando o nome já é de outra biblioteca
  label: string;
  isValidName(name: string): boolean;
  // forma gravada no vínculo
  packageName(name: string): string;
};

const ECOSYSTEMS: Record<ImportEcosystem, EcosystemRules> = {
  npm: {
    label: "npm",
    isValidName: isValidNpmPackageName,
    packageName: (name) => name,
  },
  pypi: {
    label: "PyPI",
    isValidName: isValidPypiPackageName,
    packageName: normalizePypiPackageName,
  },
};

// nome do pacote como fica no vínculo: dois itens com o mesmo resultado são o
// mesmo pacote (a rota recusa a lista)
export function importPackageName(
  ecosystem: ImportEcosystem,
  name: string,
): string {
  return ECOSYSTEMS[ecosystem].packageName(name);
}

type ResolvedItem = {
  // biblioteca do catálogo usada pelo item (undefined = criar)
  library: LibraryDetailRecord | undefined;
  libraryName: string;
  // pacote a vincular; null = não vincula (já vinculada ou nome inválido)
  packageToLink: string | null;
};

// Encontra a biblioteca de cada item, na ordem: a já vinculada ao pacote; a de
// mesmo nome (do arquivo ou normalizado), se não for do outro ecossistema; a
// "<nome> (PyPI)"/"<nome> (npm)"; senão, cria. Duas linhas nunca caem na mesma
// biblioteca — associar duas vezes abortaria a importação inteira. Ver
// docs/DECISIONS.md
async function resolveLibraries(
  repository: ImportLibrariesRepository,
  ecosystem: ImportEcosystem,
  items: ImportItemInput[],
): Promise<ResolvedItem[]> {
  const { label, isValidName, packageName } = ECOSYSTEMS[ecosystem];
  const candidates = items.map(({ name }) => ({
    name,
    packageName: isValidName(name) ? packageName(name) : null,
    suffixedName: `${name} (${label})`,
  }));

  const names = candidates.flatMap((item) => [
    item.name,
    item.packageName ?? item.name,
    item.suffixedName,
  ]);
  const packageNames = candidates.flatMap((item) => item.packageName ?? []);
  const [sameName, linked] = await Promise.all([
    repository.findLibrariesByNames([...new Set(names)]),
    repository.findLibrariesByPackages(ecosystem, packageNames),
  ]);
  const byName = new Map(sameName.map((library) => [library.name, library]));
  const byPackage = new Map(
    linked.map((library) => [library.packageName, library]),
  );

  // o pacote vinculado tem prioridade sobre o nome, em qualquer ordem da lista
  const used = new Set(
    linked
      .filter((library) => packageNames.includes(library.packageName ?? ""))
      .map((library) => library.id),
  );

  return candidates.map((item) => {
    const owner = item.packageName ? byPackage.get(item.packageName) : null;
    if (owner) {
      return { library: owner, libraryName: owner.name, packageToLink: null };
    }

    const library = [item.name, item.packageName, item.suffixedName]
      .map((name) => (name ? byName.get(name) : undefined))
      .find(
        (found) =>
          found &&
          !used.has(found.id) &&
          (!found.ecosystem || found.ecosystem === ecosystem),
      );
    if (library) {
      used.add(library.id);
      return {
        library,
        libraryName: library.name,
        // vinculada a outro pacote do mesmo ecossistema: fica como está
        packageToLink: library.packageName ? null : item.packageName,
      };
    }

    return {
      library: undefined,
      libraryName: byName.has(item.name) ? item.suffixedName : item.name,
      packageToLink: item.packageName,
    };
  });
}

// item do relatório + o que só a gravação precisa
type ClassifiedItem = {
  report: ImportReportItem;
  packageToLink: string | null;
};

async function classify(
  repository: ImportLibrariesRepository,
  { projectId, ecosystem, items }: ImportLibrariesInput,
): Promise<ClassifiedItem[]> {
  const [resolved, projectLibraries] = await Promise.all([
    resolveLibraries(repository, ecosystem, items),
    repository.findLibrariesByProjectId(projectId),
  ]);
  const versionByLibraryId = new Map(
    projectLibraries.map((library) => [library.id, library.version]),
  );

  return items.map(({ name, version }, index) => {
    const { library, libraryName, packageToLink } = resolved[index];
    const previousVersion = library
      ? (versionByLibraryId.get(library.id) ?? null)
      : null;

    let action: ImportAction;
    if (!library) {
      action = "create";
    } else if (!versionByLibraryId.has(library.id)) {
      action = "associate";
    } else if (version === undefined || version === previousVersion) {
      // version omitida nunca apaga a versão já gravada
      action = "unchanged";
    } else {
      action = "updateVersion";
    }

    return {
      report: {
        name,
        libraryName,
        version: version ?? null,
        action,
        libraryId: library?.id ?? null,
        previousVersion,
        linkPackage: packageToLink !== null,
      },
      packageToLink,
    };
  });
}

// só o vínculo: metadados e package_checked_at nulos até o "Verificar"
function linkOnly(
  ecosystem: ImportEcosystem,
  packageName: string,
): LibraryPackageColumns {
  return {
    ecosystem,
    packageName,
    latestVersion: null,
    deprecated: null,
    packageDescription: null,
    license: null,
    homepageUrl: null,
    repositoryUrl: null,
    packageCheckedAt: null,
    peerDependencies: null,
  };
}

async function apply(
  repository: ImportLibrariesRepository,
  { projectId, ecosystem }: ImportLibrariesInput,
  items: ClassifiedItem[],
): Promise<ImportReportItem[]> {
  const applied: ImportReportItem[] = [];

  // sequencial: tudo na mesma conexão da transação
  for (const { report: item, packageToLink } of items) {
    let libraryId = item.libraryId;

    if (item.action === "create") {
      // criada sem categoria — categoria não faz parte da importação
      const library = await repository.insertLibrary(
        packageToLink
          ? { name: item.libraryName, ecosystem, packageName: packageToLink }
          : { name: item.libraryName },
      );
      libraryId = library.id;
    } else if (packageToLink) {
      await repository.updateLibraryPackage(
        libraryId as string,
        linkOnly(ecosystem, packageToLink),
        { touchUpdatedAt: true },
      );
    }

    if (item.action === "create" || item.action === "associate") {
      await repository.insertProjectLibrary({
        projectId,
        libraryId: libraryId as string,
        version: item.version,
        categoryId: null,
      });
    }

    if (item.action === "updateVersion") {
      await repository.updateProjectLibrary(projectId, libraryId as string, {
        version: item.version,
      });
    }

    applied.push({ ...item, libraryId });
  }

  return applied;
}

function toReport(dryRun: boolean, items: ImportReportItem[]): ImportReport {
  const summary: ImportSummary = {
    create: 0,
    associate: 0,
    updateVersion: 0,
    unchanged: 0,
    linkPackage: 0,
  };

  for (const item of items) {
    summary[item.action] += 1;
    if (item.linkPackage) {
      summary.linkPackage += 1;
    }
  }

  return { dryRun, summary, items };
}

export async function importLibrariesToProject(
  repository: ProjectLibrariesImportRepository,
  input: ImportLibrariesInput,
): Promise<ImportReport> {
  const { userId, projectId, dryRun } = input;
  const project = await repository.findProjectById(projectId);

  if (!project || project.userId !== userId) {
    throw new ProjectNotFoundError();
  }

  if (dryRun) {
    const classified = await classify(repository, input);
    return toReport(
      true,
      classified.map((item) => item.report),
    );
  }

  try {
    // classificação dentro da transação: o que é aplicado é o que foi lido
    // nela, e não uma prévia que pode ter envelhecido
    const applied = await repository.transaction(async (tx) =>
      apply(tx, input, await classify(tx, input)),
    );

    return toReport(false, applied);
  } catch (error) {
    // corrida: outra requisição criou a mesma biblioteca ou associou o mesmo
    // par entre a leitura e o insert — o unique aborta a transação inteira
    if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
      throw new ProjectLibrariesImportConflictError();
    }
    throw error;
  }
}
