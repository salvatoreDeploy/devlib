import { describe, expect, it, vi } from "vitest";
import {
  linkLibraryPackage,
  refreshLibraryPackage,
  unlinkLibraryPackage,
  toLibraryResponse,
  LibraryNotFoundError,
  LibraryPackageAlreadyLinkedError,
  LibraryPackageNotLinkedError,
  type LibraryPackageRepository,
} from "./library-package.service";
import {
  NpmPackageNotFoundError,
  type NpmPackageInfo,
} from "../providers/npm.provider";

const date = new Date("2026-12-01T00:00:00Z");

const unlinked = {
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

const library = {
  id: "library-1",
  name: "tailwind css",
  categoryId: null,
  notes: null,
  createdAt: date,
  updatedAt: date,
  ...unlinked,
};

const tailwindInfo: NpmPackageInfo = {
  name: "tailwindcss",
  latestVersion: "4.1.0",
  deprecated: null,
  description: "A utility-first CSS framework",
  license: "MIT",
  homepageUrl: "https://tailwindcss.com",
  repositoryUrl: "https://github.com/tailwindlabs/tailwindcss",
  peerDependencies: [],
};

const linked = {
  ...library,
  ecosystem: "npm",
  packageName: "tailwindcss",
  latestVersion: "4.0.0",
  deprecated: null,
  packageDescription: "A utility-first CSS framework",
  license: "MIT",
  homepageUrl: "https://tailwindcss.com",
  repositoryUrl: "https://github.com/tailwindlabs/tailwindcss",
  packageCheckedAt: new Date("2026-11-01T00:00:00Z"),
  peerDependencies: [],
};

const companion = {
  id: "companion-1",
  libraryId: "library-1",
  packageName: "postcss",
  dev: false,
  position: 0,
  createdAt: date,
};

function fakeRepository(
  overrides: Partial<LibraryPackageRepository> = {},
): LibraryPackageRepository {
  return {
    findLibraryById: vi.fn().mockResolvedValue(library),
    findLibraryByPackage: vi.fn().mockResolvedValue(undefined),
    updateLibraryPackage: vi
      .fn()
      .mockImplementation(async (_id, data) => ({ ...library, ...data })),
    unlinkLibraryPackage: vi
      .fn()
      .mockImplementation(async () => ({ ...library, ...unlinked })),
    listLibraryCompanionPackages: vi.fn().mockResolvedValue([companion]),
    ...overrides,
  };
}

function fakeProvider(info: NpmPackageInfo = tailwindInfo) {
  return { getPackage: vi.fn().mockResolvedValue(info) };
}

// só o npm responde; consultar o PyPI aqui seria erro
function npm(provider: ReturnType<typeof fakeProvider>) {
  return { npm: provider, pypi: { getPackage: vi.fn() } };
}

const djangoInfo: NpmPackageInfo = {
  name: "django",
  latestVersion: "6.1.4",
  deprecated: null,
  description: "A high-level Python web framework.",
  license: "BSD-3-Clause",
  homepageUrl: "https://docs.djangoproject.com/",
  repositoryUrl: "https://github.com/django/django",
  peerDependencies: [],
};

describe("linkLibraryPackage — PyPI", () => {
  function pypi() {
    return {
      npm: { getPackage: vi.fn() },
      pypi: { getPackage: vi.fn().mockResolvedValue(djangoInfo) },
    };
  }

  it("consulta só o PyPI e grava o vínculo com o nome normalizado", async () => {
    const repository = fakeRepository();
    const providers = pypi();

    await linkLibraryPackage(repository, providers, {
      libraryId: "library-1",
      ecosystem: "pypi",
      packageName: "Django",
    });

    expect(providers.npm.getPackage).not.toHaveBeenCalled();
    expect(providers.pypi.getPackage).toHaveBeenCalledOnce();
    expect(vi.mocked(repository.updateLibraryPackage).mock.calls[0][1])
      .toMatchObject({
        ecosystem: "pypi",
        packageName: "django",
        latestVersion: "6.1.4",
        license: "BSD-3-Clause",
      });
  });

  it("o conflito é checado pelo nome normalizado (Flask_SQLAlchemy = flask-sqlalchemy)", async () => {
    const repository = fakeRepository({
      findLibraryByPackage: vi
        .fn()
        .mockResolvedValue({ ...library, id: "library-2", name: "flask db" }),
    });
    const providers = pypi();

    const error = await linkLibraryPackage(repository, providers, {
      libraryId: "library-1",
      ecosystem: "pypi",
      packageName: "Flask_SQLAlchemy",
    }).catch((e) => e);

    expect(repository.findLibraryByPackage).toHaveBeenCalledWith(
      "pypi",
      "flask-sqlalchemy",
    );
    expect(error).toBeInstanceOf(LibraryPackageAlreadyLinkedError);
    expect(providers.pypi.getPackage).not.toHaveBeenCalled();
  });

  it.each([
    ["trocar de npm pra PyPI apaga os complementares", linked, true],
    ["sem vínculo antes, não há o que apagar", library, undefined],
    [
      "continuar no PyPI não apaga",
      { ...linked, ecosystem: "pypi", packageName: "flask" },
      undefined,
    ],
  ])("%s", async (_case, current, clearCompanionPackages) => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(current),
    });

    await linkLibraryPackage(repository, pypi(), {
      libraryId: "library-1",
      ecosystem: "pypi",
      packageName: "django",
    });

    expect(vi.mocked(repository.updateLibraryPackage).mock.calls[0][2]).toEqual(
      { touchUpdatedAt: true, clearCompanionPackages },
    );
  });

  it("verificar usa o provider do ecossistema vinculado", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue({
        ...linked,
        ecosystem: "pypi",
        packageName: "django",
      }),
    });
    const providers = pypi();

    await refreshLibraryPackage(repository, providers, "library-1");

    expect(providers.pypi.getPackage).toHaveBeenCalledWith("django");
    expect(providers.npm.getPackage).not.toHaveBeenCalled();
    expect(vi.mocked(repository.updateLibraryPackage).mock.calls[0][1])
      .toMatchObject({ ecosystem: "pypi", latestVersion: "6.1.4" });
  });
});

describe("linkLibraryPackage", () => {
  it("consulta o npm e grava o vínculo + metadados com a data da verificação, mexendo em updatedAt", async () => {
    const repository = fakeRepository();
    const provider = fakeProvider();
    const before = Date.now();

    await linkLibraryPackage(repository, npm(provider), {
      libraryId: "library-1",
      ecosystem: "npm",
      packageName: "tailwindcss",
    });

    expect(provider.getPackage).toHaveBeenCalledWith("tailwindcss");
    const [id, data, options] = vi.mocked(repository.updateLibraryPackage).mock
      .calls[0];
    expect(id).toBe("library-1");
    expect(data).toMatchObject({
      ecosystem: "npm",
      packageName: "tailwindcss",
      latestVersion: "4.1.0",
      deprecated: null,
      packageDescription: "A utility-first CSS framework",
      license: "MIT",
      homepageUrl: "https://tailwindcss.com",
      repositoryUrl: "https://github.com/tailwindlabs/tailwindcss",
    });
    expect(data.packageCheckedAt?.getTime()).toBeGreaterThanOrEqual(before);
    expect(options).toEqual({ touchUpdatedAt: true });
  });

  it("devolve a biblioteca gravada com os pacotes complementares", async () => {
    const repository = fakeRepository();

    const result = await linkLibraryPackage(repository, npm(fakeProvider()), {
      libraryId: "library-1",
      ecosystem: "npm",
      packageName: "tailwindcss",
    });

    expect(result.packageName).toBe("tailwindcss");
    expect(result.companionPackages).toEqual([companion]);
    expect(repository.listLibraryCompanionPackages).toHaveBeenCalledWith(
      "library-1",
    );
  });

  it("grava os peers do npm junto com os metadados", async () => {
    const repository = fakeRepository();
    const peers = [
      { packageName: "postcss", versionRange: "^8", optional: false },
      { packageName: "@types/node", versionRange: "*", optional: true },
    ];

    await linkLibraryPackage(
      repository,
      npm(fakeProvider({ ...tailwindInfo, peerDependencies: peers })),
      { libraryId: "library-1", ecosystem: "npm", packageName: "tailwindcss" },
    );

    const [, data] = vi.mocked(repository.updateLibraryPackage).mock.calls[0];
    expect(data.peerDependencies).toEqual(peers);
  });

  it("biblioteca inexistente: LibraryNotFoundError sem consultar o npm", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });
    const provider = fakeProvider();

    await expect(
      linkLibraryPackage(repository, npm(provider), {
        libraryId: "x",
        ecosystem: "npm",
        packageName: "tailwindcss",
      }),
    ).rejects.toBeInstanceOf(LibraryNotFoundError);
    expect(provider.getPackage).not.toHaveBeenCalled();
  });

  it("pacote já vinculado a OUTRA biblioteca: erro com o nome dela, sem consultar o npm", async () => {
    const repository = fakeRepository({
      findLibraryByPackage: vi
        .fn()
        .mockResolvedValue({ ...linked, id: "library-2", name: "tailwindcss" }),
    });
    const provider = fakeProvider();

    const error = await linkLibraryPackage(repository, npm(provider), {
      libraryId: "library-1",
      ecosystem: "npm",
      packageName: "tailwindcss",
    }).catch((e) => e);

    expect(error).toBeInstanceOf(LibraryPackageAlreadyLinkedError);
    expect(error.message).toBe(
      'O pacote "tailwindcss" já está vinculado à biblioteca "tailwindcss"',
    );
    expect(repository.findLibraryByPackage).toHaveBeenCalledWith(
      "npm",
      "tailwindcss",
    );
    expect(provider.getPackage).not.toHaveBeenCalled();
  });

  it("vincular de novo ao mesmo pacote é permitido (atualiza os dados)", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(linked),
      findLibraryByPackage: vi.fn().mockResolvedValue(linked),
    });

    await linkLibraryPackage(repository, npm(fakeProvider()), {
      libraryId: "library-1",
      ecosystem: "npm",
      packageName: "tailwindcss",
    });

    expect(repository.updateLibraryPackage).toHaveBeenCalledOnce();
  });

  it("erros do provider (ex: pacote não encontrado) sobem sem gravar nada", async () => {
    const repository = fakeRepository();
    const provider = {
      getPackage: vi
        .fn()
        .mockRejectedValue(new NpmPackageNotFoundError("nao-existe")),
    };

    await expect(
      linkLibraryPackage(repository, npm(provider), {
        libraryId: "library-1",
        ecosystem: "npm",
        packageName: "nao-existe",
      }),
    ).rejects.toBeInstanceOf(NpmPackageNotFoundError);
    expect(repository.updateLibraryPackage).not.toHaveBeenCalled();
  });

  it("corrida: o unique do banco (23505) vira LibraryPackageAlreadyLinkedError", async () => {
    const repository = fakeRepository({
      updateLibraryPackage: vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error("duplicate"), { code: "23505" }),
        ),
    });

    const error = await linkLibraryPackage(repository, npm(fakeProvider()), {
      libraryId: "library-1",
      ecosystem: "npm",
      packageName: "tailwindcss",
    }).catch((e) => e);

    expect(error).toBeInstanceOf(LibraryPackageAlreadyLinkedError);
    expect(error.message).toBe(
      'O pacote "tailwindcss" já está vinculado a outra biblioteca',
    );
  });
});

describe("refreshLibraryPackage", () => {
  it("rebusca o pacote vinculado e grava só os metadados (não mexe em updatedAt)", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(linked),
    });
    const provider = fakeProvider();

    await refreshLibraryPackage(repository, npm(provider), "library-1");

    expect(provider.getPackage).toHaveBeenCalledWith("tailwindcss");
    const [, data, options] = vi.mocked(repository.updateLibraryPackage).mock
      .calls[0];
    expect(data).toMatchObject({
      ecosystem: "npm",
      packageName: "tailwindcss",
      latestVersion: "4.1.0",
    });
    expect(options).toEqual({ touchUpdatedAt: false });
  });

  it("devolve a biblioteca com os pacotes complementares", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(linked),
    });

    const result = await refreshLibraryPackage(
      repository,
      npm(fakeProvider()),
      "library-1",
    );

    expect(result.companionPackages).toEqual([companion]);
  });

  it("regrava os peers com o que o npm devolve agora", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue({
        ...linked,
        peerDependencies: [
          { packageName: "antigo", versionRange: "*", optional: false },
        ],
      }),
    });
    const peers = [{ packageName: "postcss", versionRange: "^8", optional: false }];

    await refreshLibraryPackage(
      repository,
      npm(fakeProvider({ ...tailwindInfo, peerDependencies: peers })),
      "library-1",
    );

    const [, data] = vi.mocked(repository.updateLibraryPackage).mock.calls[0];
    expect(data.peerDependencies).toEqual(peers);
  });

  it("sem vínculo: LibraryPackageNotLinkedError sem consultar o npm", async () => {
    const repository = fakeRepository();
    const provider = fakeProvider();

    await expect(
      refreshLibraryPackage(repository, npm(provider), "library-1"),
    ).rejects.toBeInstanceOf(LibraryPackageNotLinkedError);
    expect(provider.getPackage).not.toHaveBeenCalled();
  });

  it("biblioteca inexistente: LibraryNotFoundError", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      refreshLibraryPackage(repository, npm(fakeProvider()), "x"),
    ).rejects.toBeInstanceOf(LibraryNotFoundError);
  });
});

describe("unlinkLibraryPackage", () => {
  it("limpa o vínculo e apaga os pacotes complementares (no repositório, numa transação)", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(linked),
    });

    const result = await unlinkLibraryPackage(repository, "library-1");

    expect(repository.unlinkLibraryPackage).toHaveBeenCalledWith("library-1");
    expect(repository.updateLibraryPackage).not.toHaveBeenCalled();
    expect(result).toMatchObject(unlinked);
    // sem vínculo não sobra complementar — nem precisa consultar
    expect(result.companionPackages).toEqual([]);
    expect(repository.listLibraryCompanionPackages).not.toHaveBeenCalled();
  });

  it("excluída entre a leitura e o update: LibraryNotFoundError", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(linked),
      unlinkLibraryPackage: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      unlinkLibraryPackage(repository, "library-1"),
    ).rejects.toBeInstanceOf(LibraryNotFoundError);
  });

  it("biblioteca inexistente: LibraryNotFoundError", async () => {
    const repository = fakeRepository({
      findLibraryById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(unlinkLibraryPackage(repository, "x")).rejects.toBeInstanceOf(
      LibraryNotFoundError,
    );
  });
});

describe("toLibraryResponse", () => {
  it("sem vínculo: package null e sem as colunas soltas", () => {
    const response = toLibraryResponse({ ...library, companionPackages: [] });

    expect(response).toEqual({
      id: "library-1",
      name: "tailwind css",
      categoryId: null,
      notes: null,
      createdAt: date,
      updatedAt: date,
      package: null,
      companionPackages: [],
    });
  });

  it("companionPackages só com packageName e dev, na ordem recebida", () => {
    const response = toLibraryResponse({
      ...linked,
      companionPackages: [
        companion,
        { ...companion, id: "companion-2", packageName: "autoprefixer", dev: true, position: 1 },
      ],
    });

    expect(response.companionPackages).toEqual([
      { packageName: "postcss", dev: false },
      { packageName: "autoprefixer", dev: true },
    ]);
  });

  it("com vínculo: package com os metadados e checkedAt", () => {
    expect(
      toLibraryResponse({ ...linked, companionPackages: [] }).package,
    ).toEqual({
      ecosystem: "npm",
      name: "tailwindcss",
      latestVersion: "4.0.0",
      deprecated: null,
      description: "A utility-first CSS framework",
      license: "MIT",
      homepageUrl: "https://tailwindcss.com",
      repositoryUrl: "https://github.com/tailwindlabs/tailwindcss",
      checkedAt: new Date("2026-11-01T00:00:00Z"),
      peerDependencies: [],
    });
  });

  it("com vínculo: package.peerDependencies traz os peers guardados; null se nunca verificado", () => {
    const peers = [
      { packageName: "postcss", versionRange: "^8", optional: false },
      { packageName: "@types/node", versionRange: "*", optional: true },
    ];

    expect(
      toLibraryResponse({
        ...linked,
        peerDependencies: peers,
        companionPackages: [],
      }).package?.peerDependencies,
    ).toEqual(peers);
    expect(
      toLibraryResponse({
        ...linked,
        peerDependencies: null,
        companionPackages: [],
      }).package?.peerDependencies,
    ).toBeNull();
  });

  it("registro sem as colunas de pacote (ex: vindo de outra consulta) vira package null", () => {
    const { ecosystem, packageName, ...withoutPackage } = linked;
    void ecosystem;
    void packageName;

    expect(
      toLibraryResponse({ ...withoutPackage, companionPackages: [] }).package,
    ).toBeNull();
  });
});
