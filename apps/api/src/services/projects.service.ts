import type {
  ProjectRecord,
  ProjectOverviewRecord,
  ProjectsRepository,
} from "../repositories/projects.repository";
import type { ProjectLibraryRecord } from "../repositories/libraries.repository";
import { PG_UNIQUE_VIOLATION, pgErrorCode } from "../repositories/pg-errors";
import { computeAssociationStatus, type LibraryStatus } from "./library-status";

export type {
  ProjectRecord,
  ProjectsRepository,
  ProjectLibraryRecord,
  ProjectOverviewRecord,
};

export type ProjectLibrariesRepository = ProjectsRepository & {
  findLibrariesByProjectId(projectId: string): Promise<ProjectLibraryRecord[]>;
};

export type ProjectLibraryWithStatus = Omit<
  ProjectLibraryRecord,
  "ecosystem" | "deprecated"
> & {
  status: LibraryStatus | null;
};

export type ProjectsOverviewRepository = {
  findProjectsOverview(userId: string): Promise<ProjectOverviewRecord[]>;
};

export class ProjectNotFoundError extends Error {
  constructor() {
    super("Projeto não encontrado");
    this.name = "ProjectNotFoundError";
  }
}

export class ProjectNameAlreadyExistsError extends Error {
  constructor(name: string) {
    super(`Já existe um projeto com o nome "${name}"`);
    this.name = "ProjectNameAlreadyExistsError";
  }
}

export type CreateProjectInput = {
  userId: string;
  name: string;
  description?: string | null;
};

export async function createProject(
  repository: ProjectsRepository,
  input: CreateProjectInput,
): Promise<ProjectRecord> {
  const existing = await repository.findProjectByUserIdAndName(
    input.userId,
    input.name,
  );

  if (existing) {
    throw new ProjectNameAlreadyExistsError(input.name);
  }

  try {
    return await repository.insertProject(input);
  } catch (error) {
    // corrida: outro projeto do mesmo usuário com o mesmo nome entre a
    // checagem e o insert — o unique(user_id, name) do banco barra
    if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
      throw new ProjectNameAlreadyExistsError(input.name);
    }
    throw error;
  }
}

export async function listProjects(
  repository: ProjectsRepository,
  userId: string,
): Promise<ProjectRecord[]> {
  return repository.findProjectsByUserId(userId);
}

export type ProjectOwnerInput = {
  userId: string;
  projectId: string;
};

export async function getProject(
  repository: ProjectsRepository,
  { userId, projectId }: ProjectOwnerInput,
): Promise<ProjectRecord> {
  const project = await repository.findProjectById(projectId);

  if (!project || project.userId !== userId) {
    throw new ProjectNotFoundError();
  }

  return project;
}

export type UpdateProjectInput = ProjectOwnerInput & {
  data: { name?: string; description?: string | null };
};

export async function updateProject(
  repository: ProjectsRepository,
  { userId, projectId, data }: UpdateProjectInput,
): Promise<ProjectRecord> {
  await getProject(repository, { userId, projectId });

  if (data.name) {
    const existing = await repository.findProjectByUserIdAndName(
      userId,
      data.name,
    );

    if (existing && existing.id !== projectId) {
      throw new ProjectNameAlreadyExistsError(data.name);
    }
  }

  let updated: Awaited<ReturnType<ProjectsRepository["updateProject"]>>;
  try {
    updated = await repository.updateProject(projectId, data);
  } catch (error) {
    // corrida: outro projeto do usuário assumiu o nome entre a checagem e o update
    if (data.name && pgErrorCode(error) === PG_UNIQUE_VIOLATION) {
      throw new ProjectNameAlreadyExistsError(data.name);
    }
    throw error;
  }

  if (!updated) {
    throw new ProjectNotFoundError();
  }

  return updated;
}

export async function listProjectLibraries(
  repository: ProjectLibrariesRepository,
  { userId, projectId }: ProjectOwnerInput,
): Promise<ProjectLibraryWithStatus[]> {
  await getProject(repository, { userId, projectId });

  const rows = await repository.findLibrariesByProjectId(projectId);
  // a mensagem de depreciação fica no detalhe da biblioteca; aqui só o status
  return rows.map(({ ecosystem, deprecated, ...row }) => ({
    ...row,
    status: computeAssociationStatus({
      ecosystem,
      version: row.version,
      latestVersion: row.latestVersion,
      deprecated,
    }),
  }));
}

export async function deleteProject(
  repository: ProjectsRepository,
  { userId, projectId }: ProjectOwnerInput,
): Promise<void> {
  await getProject(repository, { userId, projectId });
  await repository.deleteProject(projectId);
}

export async function listProjectsOverview(
  repository: ProjectsOverviewRepository,
  userId: string,
): Promise<ProjectOverviewRecord[]> {
  return repository.findProjectsOverview(userId);
}
