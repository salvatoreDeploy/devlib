import type {
  LibraryDetailRecord,
  LibraryPackageColumns,
  LibraryRecord,
  LibrariesRepository as LibrariesDataRepository,
} from "../repositories/libraries.repository";
import { PG_UNIQUE_VIOLATION, pgErrorCode } from "../repositories/pg-errors";
import type { NpmPackageInfo } from "../providers/npm.provider";
import { LibraryNotFoundError } from "./libraries.service";

export { LibraryNotFoundError };

// Vínculo de uma biblioteca do catálogo com o pacote no registry e seus
// metadados guardados (Sprint 6). O registry só é acessado pelo provider
// injetado — o service nunca chama o npm direto.

export type LibraryPackageRepository = Pick<
  LibrariesDataRepository,
  "findLibraryById" | "findLibraryByPackage" | "updateLibraryPackage"
>;

export type PackageProvider = {
  getPackage(name: string): Promise<NpmPackageInfo>;
};

export class LibraryPackageAlreadyLinkedError extends Error {
  constructor(packageName: string, otherLibraryName?: string) {
    super(
      otherLibraryName
        ? `O pacote "${packageName}" já está vinculado à biblioteca "${otherLibraryName}"`
        : `O pacote "${packageName}" já está vinculado a outra biblioteca`,
    );
    this.name = "LibraryPackageAlreadyLinkedError";
  }
}

export class LibraryPackageNotLinkedError extends Error {
  constructor() {
    super(
      "A biblioteca não está vinculada a nenhum pacote — vincule antes de verificar",
    );
    this.name = "LibraryPackageNotLinkedError";
  }
}

const UNLINKED: LibraryPackageColumns = {
  ecosystem: null,
  packageName: null,
  latestVersion: null,
  deprecated: null,
  packageDescription: null,
  license: null,
  homepageUrl: null,
  repositoryUrl: null,
  packageCheckedAt: null,
};

function packageColumns(
  ecosystem: string,
  info: NpmPackageInfo,
): LibraryPackageColumns {
  return {
    ecosystem,
    packageName: info.name,
    latestVersion: info.latestVersion,
    deprecated: info.deprecated,
    packageDescription: info.description,
    license: info.license,
    homepageUrl: info.homepageUrl,
    repositoryUrl: info.repositoryUrl,
    packageCheckedAt: new Date(),
  };
}

async function requireLibrary(
  repository: LibraryPackageRepository,
  id: string,
): Promise<LibraryDetailRecord> {
  const library = await repository.findLibraryById(id);
  if (!library) {
    throw new LibraryNotFoundError();
  }
  return library;
}

async function save(
  repository: LibraryPackageRepository,
  id: string,
  data: LibraryPackageColumns,
  touchUpdatedAt: boolean,
): Promise<LibraryDetailRecord> {
  let updated: LibraryDetailRecord | undefined;
  try {
    updated = await repository.updateLibraryPackage(id, data, {
      touchUpdatedAt,
    });
  } catch (error) {
    // corrida: outra requisição vinculou o mesmo pacote entre a checagem e o
    // update — o índice único (ecosystem, package_name) barra
    if (data.packageName && pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
      throw new LibraryPackageAlreadyLinkedError(data.packageName);
    }
    throw error;
  }
  // excluída entre a leitura e o update
  if (!updated) {
    throw new LibraryNotFoundError();
  }
  return updated;
}

export type LinkLibraryPackageInput = {
  libraryId: string;
  ecosystem: "npm";
  packageName: string;
};

export async function linkLibraryPackage(
  repository: LibraryPackageRepository,
  provider: PackageProvider,
  { libraryId, ecosystem, packageName }: LinkLibraryPackageInput,
): Promise<LibraryDetailRecord> {
  await requireLibrary(repository, libraryId);

  // checa o conflito antes de ir à rede
  const owner = await repository.findLibraryByPackage(ecosystem, packageName);
  if (owner && owner.id !== libraryId) {
    throw new LibraryPackageAlreadyLinkedError(packageName, owner.name);
  }

  // erros do provider (nome inválido, não encontrado, indisponível) sobem
  // pra rota mapear — nada é gravado
  const info = await provider.getPackage(packageName);

  return save(repository, libraryId, packageColumns(ecosystem, info), true);
}

export async function refreshLibraryPackage(
  repository: LibraryPackageRepository,
  provider: PackageProvider,
  libraryId: string,
): Promise<LibraryDetailRecord> {
  const library = await requireLibrary(repository, libraryId);

  if (!library.ecosystem || !library.packageName) {
    throw new LibraryPackageNotLinkedError();
  }

  const info = await provider.getPackage(library.packageName);

  return save(
    repository,
    libraryId,
    packageColumns(library.ecosystem, info),
    false,
  );
}

export async function unlinkLibraryPackage(
  repository: LibraryPackageRepository,
  libraryId: string,
): Promise<LibraryDetailRecord> {
  await requireLibrary(repository, libraryId);

  return save(repository, libraryId, UNLINKED, true);
}

export type LibraryPackageResponse = {
  ecosystem: string;
  name: string;
  latestVersion: string | null;
  deprecated: string | null;
  description: string | null;
  license: string | null;
  homepageUrl: string | null;
  repositoryUrl: string | null;
  checkedAt: Date | null;
};

export type LibraryResponse = LibraryRecord & {
  configSnippet: string | null;
  package: LibraryPackageResponse | null;
};

// colunas soltas do banco → bloco `package` (null = sem vínculo)
export function toLibraryResponse(
  record: LibraryRecord & Partial<LibraryPackageColumns>,
): LibraryResponse {
  const {
    ecosystem,
    packageName,
    latestVersion,
    deprecated,
    packageDescription,
    license,
    homepageUrl,
    repositoryUrl,
    packageCheckedAt,
    ...library
  } = record;

  return {
    ...library,
    configSnippet: library.configSnippet ?? null,
    package:
      ecosystem && packageName
        ? {
            ecosystem,
            name: packageName,
            latestVersion: latestVersion ?? null,
            deprecated: deprecated ?? null,
            description: packageDescription ?? null,
            license: license ?? null,
            homepageUrl: homepageUrl ?? null,
            repositoryUrl: repositoryUrl ?? null,
            checkedAt: packageCheckedAt ?? null,
          }
        : null,
  };
}
