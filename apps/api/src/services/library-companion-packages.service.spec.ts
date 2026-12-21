import { describe, it, expect, vi } from "vitest";
import { LibraryNotFoundError } from "./libraries.service";
import {
  getLibraryWithCompanionPackages,
  replaceLibraryCompanionPackages,
  CompanionPackageIsLinkedPackageError,
  LibraryNotLinkedToNpmError,
  type LibraryCompanionPackagesRepository,
} from "./library-companion-packages.service";

const date = new Date("2026-12-17T00:00:00Z");

const unlinkedLibrary = {
  id: "library-1",
  name: "Drizzle ORM",
  categoryId: null,
  notes: null,
  createdAt: date,
  updatedAt: date,
  ecosystem: null,
  packageName: null,
  latestVersion: null,
  deprecated: null,
  packageDescription: null,
  license: null,
  homepageUrl: null,
  repositoryUrl: null,
  packageCheckedAt: null,
  peerDependencies: null,
};

const linkedLibrary = {
  ...unlinkedLibrary,
  ecosystem: "npm",
  packageName: "drizzle-orm",
};

const companion = {
  id: "companion-1",
  libraryId: "library-1",
  packageName: "pg",
  dev: false,
  position: 0,
  createdAt: date,
};

function fakeRepository(
  overrides: Partial<LibraryCompanionPackagesRepository> = {},
): LibraryCompanionPackagesRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(linkedLibrary),
    listLibraryCompanionPackages: vi.fn().mockResolvedValue([companion]),
    replaceLibraryCompanionPackages: vi.fn().mockResolvedValue([companion]),
    ...overrides,
  };
}

describe("getLibraryWithCompanionPackages", () => {
  it("devolve a biblioteca com os pacotes complementares", async () => {
    const repository = fakeRepository();

    const result = await getLibraryWithCompanionPackages(
      repository,
      "library-1",
    );

    expect(result).toEqual({ ...linkedLibrary, companionPackages: [companion] });
    expect(repository.listLibraryCompanionPackages).toHaveBeenCalledWith(
      "library-1",
    );
  });

  it("lança LibraryNotFoundError quando a biblioteca não existe", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      getLibraryWithCompanionPackages(repository, "x"),
    ).rejects.toBeInstanceOf(LibraryNotFoundError);
    expect(repository.listLibraryCompanionPackages).not.toHaveBeenCalled();
  });
});

describe("replaceLibraryCompanionPackages", () => {
  it("regrava a lista na ordem recebida e devolve o que foi gravado", async () => {
    const repository = fakeRepository();
    const companions = [
      { packageName: "pg", dev: false },
      { packageName: "drizzle-kit", dev: true },
    ];

    const result = await replaceLibraryCompanionPackages(
      repository,
      "library-1",
      companions,
    );

    expect(repository.replaceLibraryCompanionPackages).toHaveBeenCalledWith(
      "library-1",
      companions,
    );
    expect(result).toEqual([companion]);
  });

  it("lista vazia é aceita (apaga todos)", async () => {
    const repository = fakeRepository();

    await replaceLibraryCompanionPackages(repository, "library-1", []);

    expect(repository.replaceLibraryCompanionPackages).toHaveBeenCalledWith(
      "library-1",
      [],
    );
  });

  it("lança LibraryNotFoundError quando a biblioteca não existe", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      replaceLibraryCompanionPackages(repository, "x", []),
    ).rejects.toBeInstanceOf(LibraryNotFoundError);
    expect(repository.replaceLibraryCompanionPackages).not.toHaveBeenCalled();
  });

  it("biblioteca sem vínculo npm: LibraryNotLinkedToNpmError sem gravar", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(unlinkedLibrary),
    });

    await expect(
      replaceLibraryCompanionPackages(repository, "library-1", [
        { packageName: "pg", dev: false },
      ]),
    ).rejects.toBeInstanceOf(LibraryNotLinkedToNpmError);
    expect(repository.replaceLibraryCompanionPackages).not.toHaveBeenCalled();
  });

  it("um complementar igual ao pacote vinculado: CompanionPackageIsLinkedPackageError sem gravar", async () => {
    const repository = fakeRepository();

    const error = await replaceLibraryCompanionPackages(
      repository,
      "library-1",
      [
        { packageName: "pg", dev: false },
        { packageName: "drizzle-orm", dev: false },
      ],
    ).catch((e) => e);

    expect(error).toBeInstanceOf(CompanionPackageIsLinkedPackageError);
    expect(error.message).toBe(
      '"drizzle-orm" é o pacote vinculado à biblioteca — não pode ser complementar',
    );
    expect(repository.replaceLibraryCompanionPackages).not.toHaveBeenCalled();
  });
});
