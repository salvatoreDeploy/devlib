import type {
  LibraryDetailRecord,
  LibraryPackageColumns,
  LibraryRecord,
  LibrariesRepository as LibrariesDataRepository,
} from "../repositories/libraries.repository";
import type { LibraryPeerDependency } from "@devlib/db";
import type { LibraryCompanionPackageRecord } from "../repositories/library-companion-packages.repository";
import { PG_UNIQUE_VIOLATION, pgErrorCode } from "../repositories/pg-errors";
import type {
  Ecosystem,
  PackageInfo,
  PackageProviders,
} from "../providers/package-registry";
import { normalizePypiPackageName } from "../providers/pypi.provider";
import { LibraryNotFoundError } from "./libraries.service";

export { LibraryNotFoundError };

// Vínculo de uma biblioteca do catálogo com o pacote no registry e seus
// metadados guardados (Sprint 6). O registry só é acessado pelo provider
// do ecossistema, injetado — o service nunca chama o npm ou o PyPI direto.

// o que a verificação em lote do projeto usa (sem complementares)
export type LibraryPackageRecordRepository = Pick<
  LibrariesDataRepository,
  "findLibraryById" | "findLibraryByPackage" | "updateLibraryPackage"
>;

export type LibraryPackageRepository = LibraryPackageRecordRepository &
  Pick<LibrariesDataRepository, "unlinkLibraryPackage"> & {
  listLibraryCompanionPackages(
    libraryId: string,
  ): Promise<LibraryCompanionPackageRecord[]>;
};

// as respostas de vincular/verificar/desvincular usam o mesmo schema do
// detalhe (o web grava direto no cache dele), então trazem os complementares
export type LibraryDetailWithCompanionPackages = LibraryDetailRecord & {
  companionPackages: LibraryCompanionPackageRecord[];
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

function packageColumns(
  ecosystem: string,
  info: PackageInfo,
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
    peerDependencies: info.peerDependencies,
  };
}

async function requireLibrary(
  repository: LibraryPackageRecordRepository,
  id: string,
): Promise<LibraryDetailRecord> {
  const library = await repository.findLibraryById(id);
  if (!library) {
    throw new LibraryNotFoundError();
  }
  return library;
}

async function withCompanionPackages(
  repository: LibraryPackageRepository,
  library: LibraryDetailRecord,
): Promise<LibraryDetailWithCompanionPackages> {
  const companionPackages = await repository.listLibraryCompanionPackages(
    library.id,
  );
  return { ...library, companionPackages };
}

async function save(
  repository: LibraryPackageRecordRepository,
  id: string,
  data: LibraryPackageColumns,
  options: { touchUpdatedAt: boolean; clearCompanionPackages?: boolean },
): Promise<LibraryDetailRecord> {
  let updated: LibraryDetailRecord | undefined;
  try {
    updated = await repository.updateLibraryPackage(id, data, options);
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
  ecosystem: Ecosystem;
  packageName: string;
};

export async function linkLibraryPackage(
  repository: LibraryPackageRepository,
  providers: PackageProviders,
  { libraryId, ecosystem, packageName: informedName }: LinkLibraryPackageInput,
): Promise<LibraryDetailWithCompanionPackages> {
  const current = await requireLibrary(repository, libraryId);
  // no PyPI grafias diferentes são o mesmo pacote; o banco guarda a normalizada
  const packageName =
    ecosystem === "pypi"
      ? normalizePypiPackageName(informedName)
      : informedName;

  // checa o conflito antes de ir à rede
  const owner = await repository.findLibraryByPackage(ecosystem, packageName);
  if (owner && owner.id !== libraryId) {
    throw new LibraryPackageAlreadyLinkedError(packageName, owner.name);
  }

  // erros do provider (nome inválido, não encontrado, indisponível) sobem
  // pra rota mapear — nada é gravado
  const info = await providers[ecosystem].getPackage(informedName);

  const library = await save(
    repository,
    libraryId,
    packageColumns(ecosystem, info),
    {
      touchUpdatedAt: true,
      // complementares são nomes do npm: não servem pro outro ecossistema
      ...(current.ecosystem &&
        current.ecosystem !== ecosystem && { clearCompanionPackages: true }),
    },
  );
  return withCompanionPackages(repository, library);
}

// núcleo da verificação: rebusca e grava os metadados. A verificação em lote
// do projeto (project-libraries-refresh.service) usa este direto — não
// precisa dos complementares e evitaria uma consulta a mais por biblioteca
export async function refreshLibraryPackageRecord(
  repository: LibraryPackageRecordRepository,
  providers: PackageProviders,
  libraryId: string,
): Promise<LibraryDetailRecord> {
  const library = await requireLibrary(repository, libraryId);

  if (!library.ecosystem || !library.packageName) {
    throw new LibraryPackageNotLinkedError();
  }

  // o CHECK do schema só aceita os ecossistemas com provider
  const provider = providers[library.ecosystem as Ecosystem];
  const info = await provider.getPackage(library.packageName);

  return save(
    repository,
    libraryId,
    packageColumns(library.ecosystem, info),
    { touchUpdatedAt: false },
  );
}

// verificação individual (POST /libraries/:id/package/refresh)
export async function refreshLibraryPackage(
  repository: LibraryPackageRepository,
  providers: PackageProviders,
  libraryId: string,
): Promise<LibraryDetailWithCompanionPackages> {
  const refreshed = await refreshLibraryPackageRecord(
    repository,
    providers,
    libraryId,
  );
  return withCompanionPackages(repository, refreshed);
}

// limpa o vínculo e apaga os complementares numa transação (no repositório)
// — sem vínculo, a lista não tem uso e poderia repetir o próximo pacote
// vinculado
export async function unlinkLibraryPackage(
  repository: LibraryPackageRepository,
  libraryId: string,
): Promise<LibraryDetailWithCompanionPackages> {
  await requireLibrary(repository, libraryId);

  const library = await repository.unlinkLibraryPackage(libraryId);
  // excluída entre a leitura e o update
  if (!library) {
    throw new LibraryNotFoundError();
  }
  return { ...library, companionPackages: [] };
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
  // peers sugeridos do npm; null = nunca verificado
  peerDependencies: LibraryPeerDependency[] | null;
};

export type LibraryCompanionPackageResponse = {
  packageName: string;
  dev: boolean;
};

export type LibraryResponse = LibraryRecord & {
  package: LibraryPackageResponse | null;
  companionPackages: LibraryCompanionPackageResponse[];
};

// colunas soltas do banco → bloco `package` (null = sem vínculo) +
// complementares só com o que o cliente usa
export function toLibraryResponse(
  record: LibraryRecord &
    Partial<LibraryPackageColumns> & {
      companionPackages: LibraryCompanionPackageRecord[];
    },
): LibraryResponse {
  const {
    companionPackages,
    ecosystem,
    packageName,
    latestVersion,
    deprecated,
    packageDescription,
    license,
    homepageUrl,
    repositoryUrl,
    packageCheckedAt,
    peerDependencies,
    ...library
  } = record;

  return {
    ...library,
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
            peerDependencies: peerDependencies ?? null,
          }
        : null,
    companionPackages: companionPackages.map(({ packageName, dev }) => ({
      packageName,
      dev,
    })),
  };
}
