import { authenticatedFetch } from "./http-client";
import type { PackageEcosystem } from "./libraries";

export type LibraryStatus = "up_to_date" | "outdated" | "deprecated";

export type CreateProjectInput = {
  name: string;
  description?: string;
};

export type Project = {
  id: string;
  userId: string;
  name: string;
  description: string | null;
  createdAt: string;
  updatedAt: string;
};

export type UpdateProjectInput = {
  name?: string;
  description?: string;
};

export type ProjectLibrary = {
  id: string;
  name: string;
  categoryId: string | null;
  notes: string | null;
  version: string | null;
  // categoria da biblioteca neste projeto; categoryId continua sendo a global
  projectCategoryId: string | null;
  // status da lib neste projeto, calculado pela API com os metadados do npm
  // guardados (null = sem dado: sem vínculo/verificação, sem versão ou versão
  // não interpretável)
  status: LibraryStatus | null;
  latestVersion: string | null;
  createdAt: string;
  updatedAt: string;
};

export type AssociateLibraryToProjectInput = {
  libraryId: string;
  version?: string;
  // categoria da biblioteca neste projeto; omitida = padrão da biblioteca
  categoryId?: string;
};

export type ProjectLibraryAssociation = {
  id: string;
  projectId: string;
  libraryId: string;
  version: string | null;
  categoryId: string | null;
  createdAt: string;
};

export type UpdateProjectLibraryInput = {
  version?: string | null;
  categoryId?: string | null;
};

export type ProjectOverview = Project & {
  librariesCount: number;
  libraryNames: string[];
};

export class CreateProjectError extends Error {}
export class GetProjectError extends Error {}
export class UpdateProjectError extends Error {}
export class ListProjectsError extends Error {}
export class DeleteProjectError extends Error {}
export class GetProjectLibrariesError extends Error {}
export class GetProjectsOverviewError extends Error {}
export class AssociateLibraryToProjectError extends Error {}
export class RemoveLibraryFromProjectError extends Error {}
export class UpdateProjectLibraryError extends Error {}
export class ImportProjectLibrariesError extends Error {}

export async function createProject(
  input: CreateProjectInput,
): Promise<Project> {
  const response = await authenticatedFetch("/projects", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const body = await response.json();

  if (!response.ok) {
    throw new CreateProjectError(
      body.error ?? "Não foi possível criar o projeto",
    );
  }

  return body;
}

export async function getProject(id: string): Promise<Project> {
  const response = await authenticatedFetch(`/projects/${id}`);

  const body = await response.json();

  if (!response.ok) {
    throw new GetProjectError(
      body.error ?? "Não foi possível buscar o projeto",
    );
  }

  return body;
}

export async function updateProject(
  id: string,
  input: UpdateProjectInput,
): Promise<Project> {
  const response = await authenticatedFetch(`/projects/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(input),
  });

  const body = await response.json();

  if (!response.ok) {
    throw new UpdateProjectError(
      body.error ?? "Não foi possível atualizar o projeto",
    );
  }

  return body;
}

export async function listProjects(): Promise<Project[]> {
  const response = await authenticatedFetch("/projects");

  const body = await response.json();

  if (!response.ok) {
    throw new ListProjectsError(
      body.error ?? "Não foi possível listar os projetos",
    );
  }

  return body;
}

export async function getProjectLibraries(
  id: string,
): Promise<ProjectLibrary[]> {
  const response = await authenticatedFetch(`/projects/${id}/libraries`);

  const body = await response.json();

  if (!response.ok) {
    throw new GetProjectLibrariesError(
      body.error ?? "Não foi possível buscar as bibliotecas do projeto",
    );
  }

  return body;
}

export async function getProjectsOverview(): Promise<ProjectOverview[]> {
  const response = await authenticatedFetch("/projects/overview");

  const body = await response.json();

  if (!response.ok) {
    throw new GetProjectsOverviewError(
      body.error ?? "Não foi possível listar os projetos",
    );
  }

  return body;
}

export async function deleteProject(id: string): Promise<void> {
  const response = await authenticatedFetch(`/projects/${id}`, {
    method: "DELETE",
  });

  if (!response.ok) {
    const body = await response.json();
    throw new DeleteProjectError(
      body.error ?? "Não foi possível excluir o projeto",
    );
  }
}

export async function associateLibraryToProject(
  projectId: string,
  input: AssociateLibraryToProjectInput,
): Promise<ProjectLibraryAssociation> {
  const response = await authenticatedFetch(
    `/projects/${projectId}/libraries`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );

  const body = await response.json();

  if (!response.ok) {
    throw new AssociateLibraryToProjectError(
      body.error ?? "Não foi possível associar a biblioteca ao projeto",
    );
  }

  return body;
}

export async function removeLibraryFromProject(
  projectId: string,
  libraryId: string,
): Promise<void> {
  const response = await authenticatedFetch(
    `/projects/${projectId}/libraries/${libraryId}`,
    { method: "DELETE" },
  );

  if (!response.ok) {
    const body = await response.json();
    throw new RemoveLibraryFromProjectError(
      body.error ?? "Não foi possível remover a biblioteca do projeto",
    );
  }
}

export async function updateProjectLibrary(
  projectId: string,
  libraryId: string,
  input: UpdateProjectLibraryInput,
): Promise<ProjectLibraryAssociation> {
  const response = await authenticatedFetch(
    `/projects/${projectId}/libraries/${libraryId}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );

  const body = await response.json();

  if (!response.ok) {
    throw new UpdateProjectLibraryError(
      body.error ?? "Não foi possível atualizar a biblioteca no projeto",
    );
  }

  return body;
}

export type ImportAction = "create" | "associate" | "updateVersion" | "unchanged";

export type ImportItemInput = { name: string; version?: string };

export type ImportProjectLibrariesInput = {
  ecosystem: PackageEcosystem;
  items: ImportItemInput[];
  dryRun?: boolean;
};

export type ImportReportItem = {
  name: string;
  // nome no catálogo — difere do item quando o pacote já é de outra biblioteca
  // ou o nome é de outro ecossistema ("redis (PyPI)")
  libraryName: string;
  // versão informada no item (null quando omitida)
  version: string | null;
  action: ImportAction;
  // null só em "create" no dryRun (a biblioteca ainda não existe)
  libraryId: string | null;
  // versão atual no projeto antes da importação
  previousVersion: string | null;
};

export type ImportReport = {
  dryRun: boolean;
  summary: Record<ImportAction, number>;
  items: ImportReportItem[];
};

export async function importProjectLibraries(
  projectId: string,
  input: ImportProjectLibrariesInput,
): Promise<ImportReport> {
  const response = await authenticatedFetch(
    `/projects/${projectId}/libraries/import`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );

  const body = await response.json();

  if (!response.ok) {
    throw new ImportProjectLibrariesError(
      body.error ?? "Não foi possível importar as bibliotecas",
    );
  }

  return body;
}

export type RefreshFailureReason =
  | "notFound"
  | "unavailable"
  | "invalidName"
  | "unlinked";

export type RefreshProjectLibrariesReport = {
  summary: { refreshed: number; failed: number };
  items: {
    libraryId: string;
    name: string;
    packageName: string;
    status: "refreshed" | "failed";
    latestVersion: string | null;
    reason: RefreshFailureReason | null;
    error: string | null;
  }[];
};

export class RefreshProjectLibrariesError extends Error {}

export async function refreshProjectLibraries(
  projectId: string,
): Promise<RefreshProjectLibrariesReport> {
  const response = await authenticatedFetch(
    `/projects/${projectId}/libraries/refresh`,
    { method: "POST" },
  );

  const body = await response.json();

  if (!response.ok) {
    throw new RefreshProjectLibrariesError(
      body.error ?? "Não foi possível verificar as versões",
    );
  }

  return body;
}
