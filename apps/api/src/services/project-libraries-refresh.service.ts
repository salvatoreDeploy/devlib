import type {
  LinkedLibraryRecord,
  LibrariesRepository,
} from "../repositories/libraries.repository";
import type { ProjectRecord } from "../repositories/projects.repository";
import {
  InvalidNpmPackageNameError,
  NpmPackageNotFoundError,
  NpmRegistryUnavailableError,
} from "../providers/npm.provider";
import {
  LibraryNotFoundError,
  LibraryPackageNotLinkedError,
  refreshLibraryPackageRecord,
  type LibraryPackageRecordRepository,
  type PackageProvider,
} from "./library-package.service";
import { ProjectNotFoundError } from "./projects.service";

export { ProjectNotFoundError };

// Verificação em lote das libs vinculadas de um projeto: cada lib passa pelo
// mesmo núcleo (refreshLibraryPackageRecord) da verificação individual, com no máximo
// REFRESH_CONCURRENCY consultas ao npm ao mesmo tempo.

export const REFRESH_CONCURRENCY = 5;

export type ProjectLibrariesRefreshRepository = LibraryPackageRecordRepository &
  Pick<LibrariesRepository, "findLinkedLibrariesByProjectId"> & {
    findProjectById(id: string): Promise<ProjectRecord | undefined>;
  };

export type RefreshFailureReason =
  "notFound" | "unavailable" | "invalidName" | "unlinked";

export type RefreshReportItem = {
  libraryId: string;
  name: string;
  packageName: string;
  status: "refreshed" | "failed";
  // versão mais recente gravada (null quando falhou)
  latestVersion: string | null;
  reason: RefreshFailureReason | null;
  error: string | null;
};

export type RefreshReport = {
  summary: { refreshed: number; failed: number };
  items: RefreshReportItem[];
};

export type RefreshProjectLibrariesInput = {
  userId: string;
  projectId: string;
};

// erros esperados por lib → motivo no relatório; o resto sobe (500)
function failureReason(error: unknown): RefreshFailureReason | undefined {
  if (error instanceof NpmPackageNotFoundError) return "notFound";
  if (error instanceof NpmRegistryUnavailableError) return "unavailable";
  if (error instanceof InvalidNpmPackageNameError) return "invalidName";
  // desvinculada ou excluída entre a listagem e a verificação
  if (
    error instanceof LibraryNotFoundError ||
    error instanceof LibraryPackageNotLinkedError
  ) {
    return "unlinked";
  }
  return undefined;
}

function failed(
  library: LinkedLibraryRecord,
  reason: RefreshFailureReason,
  error: string,
): RefreshReportItem {
  return {
    libraryId: library.id,
    name: library.name,
    packageName: library.packageName,
    status: "failed",
    latestVersion: null,
    reason,
    error,
  };
}

export async function refreshProjectLibraries(
  repository: ProjectLibrariesRefreshRepository,
  provider: PackageProvider,
  { userId, projectId }: RefreshProjectLibrariesInput,
): Promise<RefreshReport> {
  const project = await repository.findProjectById(projectId);

  if (!project || project.userId !== userId) {
    throw new ProjectNotFoundError();
  }

  const linked = await repository.findLinkedLibrariesByProjectId(projectId);
  const items: RefreshReportItem[] = new Array(linked.length);
  let next = 0;
  // npm fora: as libs ainda não iniciadas falham sem ir à rede (as já em
  // andamento terminam e, se deram certo, ficam gravadas)
  let registryDown = false;

  async function verify(index: number) {
    const library = linked[index];

    if (registryDown) {
      items[index] = failed(
        library,
        "unavailable",
        new NpmRegistryUnavailableError().message,
      );
      return;
    }

    try {
      const updated = await refreshLibraryPackageRecord(
        repository,
        provider,
        library.id,
      );
      items[index] = {
        libraryId: library.id,
        name: library.name,
        packageName: library.packageName,
        status: "refreshed",
        latestVersion: updated.latestVersion,
        reason: null,
        error: null,
      };
    } catch (error) {
      const reason = failureReason(error);
      if (!reason) {
        throw error;
      }
      if (reason === "unavailable") {
        registryDown = true;
      }
      items[index] = failed(library, reason, (error as Error).message);
    }
  }

  // pool simples: cada worker pega o próximo índice até acabar a lista
  async function worker() {
    while (next < linked.length) {
      const index = next;
      next += 1;
      await verify(index);
    }
  }

  await Promise.all(
    Array.from(
      { length: Math.min(REFRESH_CONCURRENCY, linked.length) },
      worker,
    ),
  );

  const refreshed = items.filter((item) => item.status === "refreshed").length;

  return {
    summary: { refreshed, failed: items.length - refreshed },
    items,
  };
}
