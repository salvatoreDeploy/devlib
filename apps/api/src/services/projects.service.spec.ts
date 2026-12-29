import { describe, it, expect, vi } from "vitest";
import {
  createProject,
  listProjects,
  getProject,
  updateProject,
  deleteProject,
  listProjectLibraries,
  listProjectsOverview,
  ProjectNotFoundError,
  ProjectNameAlreadyExistsError,
  type ProjectsRepository,
  type ProjectLibrariesRepository,
  type ProjectsOverviewRepository,
} from "./projects.service";

const project = {
  id: "project-1",
  userId: "user-1",
  name: "DevLib",
  description: "Catálogo pessoal",
  createdAt: new Date("2026-09-01T00:00:00Z"),
  updatedAt: new Date("2026-09-01T00:00:00Z"),
};

function fakeRepository(
  overrides: Partial<ProjectsRepository> = {},
): ProjectsRepository {
  return {
    insertProject: vi.fn().mockResolvedValue(project),
    findProjectsByUserId: vi.fn().mockResolvedValue([project]),
    findProjectById: vi.fn().mockResolvedValue(project),
    findProjectByUserIdAndName: vi.fn().mockResolvedValue(undefined),
    updateProject: vi.fn().mockResolvedValue(project),
    deleteProject: vi.fn().mockResolvedValue(undefined),
    ...overrides,
  };
}

describe("createProject", () => {
  it("cria o projeto quando o usuário não tem outro com o mesmo nome", async () => {
    const repository = fakeRepository();

    const result = await createProject(repository, {
      userId: "user-1",
      name: "DevLib",
      description: "Catálogo pessoal",
    });

    expect(result).toEqual(project);
    expect(repository.insertProject).toHaveBeenCalledWith({
      userId: "user-1",
      name: "DevLib",
      description: "Catálogo pessoal",
    });
  });

  it("lança ProjectNameAlreadyExistsError quando o usuário já tem um projeto com esse nome", async () => {
    const repository = fakeRepository({
      findProjectByUserIdAndName: vi.fn().mockResolvedValue(project),
    });

    await expect(
      createProject(repository, { userId: "user-1", name: "DevLib" }),
    ).rejects.toThrow(ProjectNameAlreadyExistsError);
    expect(repository.insertProject).not.toHaveBeenCalled();
  });
});

describe("listProjects", () => {
  it("retorna os projetos do usuário", async () => {
    const repository = fakeRepository();

    const result = await listProjects(repository, "user-1");

    expect(result).toEqual([project]);
    expect(repository.findProjectsByUserId).toHaveBeenCalledWith("user-1");
  });
});

describe("getProject", () => {
  it("retorna o projeto quando pertence ao usuário", async () => {
    const repository = fakeRepository();

    const result = await getProject(repository, {
      userId: "user-1",
      projectId: "project-1",
    });

    expect(result).toEqual(project);
  });

  it("lança ProjectNotFoundError quando o projeto não existe", async () => {
    const repository = fakeRepository({
      findProjectById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      getProject(repository, { userId: "user-1", projectId: "project-x" }),
    ).rejects.toThrow(ProjectNotFoundError);
  });

  it("lança ProjectNotFoundError quando o projeto é de outro usuário", async () => {
    const repository = fakeRepository({
      findProjectById: vi
        .fn()
        .mockResolvedValue({ ...project, userId: "outro-usuario" }),
    });

    await expect(
      getProject(repository, { userId: "user-1", projectId: "project-1" }),
    ).rejects.toThrow(ProjectNotFoundError);
  });
});

describe("updateProject", () => {
  it("atualiza o projeto quando pertence ao usuário e o nome não colide", async () => {
    const updated = { ...project, name: "DevLib v2" };
    const repository = fakeRepository({
      updateProject: vi.fn().mockResolvedValue(updated),
    });

    const result = await updateProject(repository, {
      userId: "user-1",
      projectId: "project-1",
      data: { name: "DevLib v2" },
    });

    expect(result).toEqual(updated);
    expect(repository.updateProject).toHaveBeenCalledWith("project-1", {
      name: "DevLib v2",
    });
  });

  it("lança ProjectNotFoundError quando o projeto não é do usuário", async () => {
    const repository = fakeRepository({
      findProjectById: vi
        .fn()
        .mockResolvedValue({ ...project, userId: "outro-usuario" }),
    });

    await expect(
      updateProject(repository, {
        userId: "user-1",
        projectId: "project-1",
        data: { name: "DevLib v2" },
      }),
    ).rejects.toThrow(ProjectNotFoundError);
    expect(repository.updateProject).not.toHaveBeenCalled();
  });

  it("lança ProjectNameAlreadyExistsError quando o novo nome já é usado por outro projeto do usuário", async () => {
    const outroProjeto = { ...project, id: "project-2", name: "Outro" };
    const repository = fakeRepository({
      findProjectByUserIdAndName: vi.fn().mockResolvedValue(outroProjeto),
    });

    await expect(
      updateProject(repository, {
        userId: "user-1",
        projectId: "project-1",
        data: { name: "Outro" },
      }),
    ).rejects.toThrow(ProjectNameAlreadyExistsError);
    expect(repository.updateProject).not.toHaveBeenCalled();
  });

  it("não lança ProjectNameAlreadyExistsError quando o nome colide com o próprio projeto (sem mudança real)", async () => {
    const repository = fakeRepository({
      findProjectByUserIdAndName: vi.fn().mockResolvedValue(project),
    });

    await updateProject(repository, {
      userId: "user-1",
      projectId: "project-1",
      data: { name: "DevLib" },
    });

    expect(repository.updateProject).toHaveBeenCalledWith("project-1", {
      name: "DevLib",
    });
  });
});

describe("listProjectLibraries", () => {
  const libraryAssociation = {
    id: "library-1",
    name: "drizzle-orm",
    categoryId: "category-1",
    notes: null,
    version: "1.2.3",
    projectCategoryId: null,
    ecosystem: "npm" as string | null,
    latestVersion: null as string | null,
    deprecated: null as string | null,
    createdAt: new Date("2026-09-03T00:00:00Z"),
    updatedAt: new Date("2026-09-03T00:00:00Z"),
  };

  function fakeProjectLibrariesRepository(
    overrides: Partial<ProjectLibrariesRepository> = {},
  ): ProjectLibrariesRepository {
    return {
      ...fakeRepository(),
      findLibrariesByProjectId: vi.fn().mockResolvedValue([libraryAssociation]),
      ...overrides,
    };
  }

  it("retorna as bibliotecas do projeto quando ele pertence ao usuário", async () => {
    const repository = fakeProjectLibrariesRepository();

    const result = await listProjectLibraries(repository, {
      userId: "user-1",
      projectId: "project-1",
    });

    expect(result).toEqual([
      {
        id: "library-1",
        name: "drizzle-orm",
        categoryId: "category-1",
        notes: null,
        version: "1.2.3",
        projectCategoryId: null,
        latestVersion: null,
        createdAt: libraryAssociation.createdAt,
        updatedAt: libraryAssociation.updatedAt,
        status: null,
      },
    ]);
    expect(repository.findLibrariesByProjectId).toHaveBeenCalledWith(
      "project-1",
    );
  });

  it("calcula o status de cada associação e não expõe a mensagem de depreciação", async () => {
    const repository = fakeProjectLibrariesRepository({
      findLibrariesByProjectId: vi.fn().mockResolvedValue([
        {
          ...libraryAssociation,
          id: "l-1",
          version: "^1.0.0",
          latestVersion: "2.0.0",
        },
        {
          ...libraryAssociation,
          id: "l-2",
          version: "^2.1.0",
          latestVersion: "2.3.0",
        },
        {
          ...libraryAssociation,
          id: "l-3",
          version: null,
          latestVersion: "2.88.2",
          deprecated: "request has been deprecated",
        },
        {
          ...libraryAssociation,
          id: "l-4",
          version: "^1.0.0",
          latestVersion: null,
        },
        {
          ...libraryAssociation,
          id: "l-5",
          version: ">=4.2,<5",
          ecosystem: "pypi",
          latestVersion: "5.2",
        },
      ]),
    });

    const result = await listProjectLibraries(repository, {
      userId: "user-1",
      projectId: "project-1",
    });

    expect(
      result.map(({ id, status, latestVersion }) => ({
        id,
        status,
        latestVersion,
      })),
    ).toEqual([
      { id: "l-1", status: "outdated", latestVersion: "2.0.0" },
      { id: "l-2", status: "up_to_date", latestVersion: "2.3.0" },
      { id: "l-3", status: "deprecated", latestVersion: "2.88.2" },
      { id: "l-4", status: null, latestVersion: null },
      { id: "l-5", status: "outdated", latestVersion: "5.2" },
    ]);
    expect(result[0]).not.toHaveProperty("deprecated");
    expect(result[0]).not.toHaveProperty("ecosystem");
  });

  it("retorna array vazio quando o projeto não tem bibliotecas associadas", async () => {
    const repository = fakeProjectLibrariesRepository({
      findLibrariesByProjectId: vi.fn().mockResolvedValue([]),
    });

    const result = await listProjectLibraries(repository, {
      userId: "user-1",
      projectId: "project-1",
    });

    expect(result).toEqual([]);
  });

  it("lança ProjectNotFoundError quando o projeto não existe", async () => {
    const repository = fakeProjectLibrariesRepository({
      findProjectById: vi.fn().mockResolvedValue(undefined),
    });

    await expect(
      listProjectLibraries(repository, {
        userId: "user-1",
        projectId: "project-x",
      }),
    ).rejects.toThrow(ProjectNotFoundError);
    expect(repository.findLibrariesByProjectId).not.toHaveBeenCalled();
  });

  it("lança ProjectNotFoundError quando o projeto é de outro usuário", async () => {
    const repository = fakeProjectLibrariesRepository({
      findProjectById: vi
        .fn()
        .mockResolvedValue({ ...project, userId: "outro-usuario" }),
    });

    await expect(
      listProjectLibraries(repository, {
        userId: "user-1",
        projectId: "project-1",
      }),
    ).rejects.toThrow(ProjectNotFoundError);
    expect(repository.findLibrariesByProjectId).not.toHaveBeenCalled();
  });
});

describe("deleteProject", () => {
  it("exclui o projeto quando pertence ao usuário", async () => {
    const repository = fakeRepository();

    await deleteProject(repository, {
      userId: "user-1",
      projectId: "project-1",
    });

    expect(repository.deleteProject).toHaveBeenCalledWith("project-1");
  });

  it("lança ProjectNotFoundError quando o projeto não é do usuário, sem excluir", async () => {
    const repository = fakeRepository({
      findProjectById: vi
        .fn()
        .mockResolvedValue({ ...project, userId: "outro-usuario" }),
    });

    await expect(
      deleteProject(repository, {
        userId: "user-1",
        projectId: "project-1",
      }),
    ).rejects.toThrow(ProjectNotFoundError);
    expect(repository.deleteProject).not.toHaveBeenCalled();
  });
});

describe("listProjectsOverview", () => {
  function fakeOverviewRepository(
    overrides: Partial<ProjectsOverviewRepository> = {},
  ): ProjectsOverviewRepository {
    return {
      findProjectsOverview: vi
        .fn()
        .mockResolvedValue([
          { ...project, librariesCount: 0, libraryNames: [] },
        ]),
      ...overrides,
    };
  }

  it("retorna os projetos do usuário informado, com librariesCount e libraryNames", async () => {
    const overview = {
      ...project,
      librariesCount: 4,
      libraryNames: ["drizzle-orm", "fastify", "zod", "vitest"],
    };
    const repository = fakeOverviewRepository({
      findProjectsOverview: vi.fn().mockResolvedValue([overview]),
    });

    const result = await listProjectsOverview(repository, "user-1");

    expect(result).toEqual([overview]);
    expect(repository.findProjectsOverview).toHaveBeenCalledWith("user-1");
  });

  it("retorna array vazio quando o usuário não tem projetos", async () => {
    const repository = fakeOverviewRepository({
      findProjectsOverview: vi.fn().mockResolvedValue([]),
    });

    const result = await listProjectsOverview(repository, "user-1");

    expect(result).toEqual([]);
  });
});

// formato do erro de unique violation do Drizzle: o erro do pg fica em cause
function uniqueViolation() {
  return new Error("Failed query: ...", {
    cause: Object.assign(new Error("duplicate key"), { code: "23505" }),
  });
}

function otherDbError() {
  return Object.assign(new Error("connection terminated"), { code: "57P01" });
}

describe("createProject/updateProject (corrida, 23505)", () => {
  it("createProject lança ProjectNameAlreadyExistsError quando o insert bate no unique (user_id, name)", async () => {
    const repository = fakeRepository({
      insertProject: vi.fn().mockRejectedValue(uniqueViolation()),
    });

    await expect(
      createProject(repository, { userId: "user-1", name: "DevLib" }),
    ).rejects.toThrow(ProjectNameAlreadyExistsError);
  });

  it("createProject relança sem alterar qualquer outro erro do insert", async () => {
    const failure = otherDbError();
    const repository = fakeRepository({
      insertProject: vi.fn().mockRejectedValue(failure),
    });

    await expect(
      createProject(repository, { userId: "user-1", name: "DevLib" }),
    ).rejects.toBe(failure);
  });

  it("updateProject lança ProjectNameAlreadyExistsError quando o update bate no unique (user_id, name)", async () => {
    const repository = fakeRepository({
      updateProject: vi.fn().mockRejectedValue(uniqueViolation()),
    });

    await expect(
      updateProject(repository, {
        userId: "user-1",
        projectId: "project-1",
        data: { name: "Outro" },
      }),
    ).rejects.toThrow(ProjectNameAlreadyExistsError);
  });

  it("updateProject relança sem alterar qualquer outro erro do update", async () => {
    const failure = otherDbError();
    const repository = fakeRepository({
      updateProject: vi.fn().mockRejectedValue(failure),
    });

    await expect(
      updateProject(repository, {
        userId: "user-1",
        projectId: "project-1",
        data: { name: "Outro" },
      }),
    ).rejects.toBe(failure);
  });
});
