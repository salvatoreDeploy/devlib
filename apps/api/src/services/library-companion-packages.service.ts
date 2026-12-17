import type {
  LibraryCompanionPackageRecord,
  LibraryCompanionPackagesRepository as LibraryCompanionPackagesDataRepository,
  NewLibraryCompanionPackage,
} from "../repositories/library-companion-packages.repository";
import type { LibraryDetailRecord } from "../repositories/libraries.repository";
import { LibraryNotFoundError } from "./libraries.service";

export type { LibraryCompanionPackageRecord, NewLibraryCompanionPackage };
export { LibraryNotFoundError };

// Pacotes instalados junto com o pacote vinculado (Sprint 6). Só existem com
// vínculo npm — desvincular apaga a lista (ver library-package.service).

export type LibraryCompanionPackagesRepository =
  LibraryCompanionPackagesDataRepository & {
    findLibraryById(id: string): Promise<LibraryDetailRecord | undefined>;
  };

export type LibraryWithCompanionPackages = LibraryDetailRecord & {
  companionPackages: LibraryCompanionPackageRecord[];
};

export class LibraryNotLinkedToNpmError extends Error {
  constructor() {
    super(
      "A biblioteca não está vinculada a um pacote npm — vincule antes de adicionar pacotes complementares",
    );
    this.name = "LibraryNotLinkedToNpmError";
  }
}

export class CompanionPackageIsLinkedPackageError extends Error {
  constructor(packageName: string) {
    super(
      `"${packageName}" é o pacote vinculado à biblioteca — não pode ser complementar`,
    );
    this.name = "CompanionPackageIsLinkedPackageError";
  }
}

async function requireLibrary(
  repository: LibraryCompanionPackagesRepository,
  libraryId: string,
): Promise<LibraryDetailRecord> {
  const library = await repository.findLibraryById(libraryId);

  if (!library) {
    throw new LibraryNotFoundError();
  }

  return library;
}

// detalhe da biblioteca (GET /libraries/:id)
export async function getLibraryWithCompanionPackages(
  repository: LibraryCompanionPackagesRepository,
  libraryId: string,
): Promise<LibraryWithCompanionPackages> {
  const library = await requireLibrary(repository, libraryId);
  const companionPackages =
    await repository.listLibraryCompanionPackages(libraryId);

  return { ...library, companionPackages };
}

// a ordem da lista recebida vira a posição de cada pacote (ordem no comando
// de instalação). Nomes repetidos na lista já foram barrados pelo zod; aqui
// fica o que depende do banco: vínculo npm e o pacote vinculado
export async function replaceLibraryCompanionPackages(
  repository: LibraryCompanionPackagesRepository,
  libraryId: string,
  companionPackages: NewLibraryCompanionPackage[],
): Promise<LibraryCompanionPackageRecord[]> {
  const library = await requireLibrary(repository, libraryId);

  if (library.ecosystem !== "npm" || !library.packageName) {
    throw new LibraryNotLinkedToNpmError();
  }

  const self = companionPackages.find(
    (companion) => companion.packageName === library.packageName,
  );
  if (self) {
    throw new CompanionPackageIsLinkedPackageError(self.packageName);
  }

  return repository.replaceLibraryCompanionPackages(
    libraryId,
    companionPackages,
  );
}
