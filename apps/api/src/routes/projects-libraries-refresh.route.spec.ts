import { describe, expect, it, vi } from "vitest";
import { buildServer } from "../server";
import { signAccessToken } from "../services/token.service";
import type { ProjectLibrariesRefreshRepository } from "../services/project-libraries-refresh.service";
import {
  NpmPackageNotFoundError,
  type NpmPackageInfo,
} from "../providers/npm.provider";
import type { AuthConfig } from "../config/env";

const fakeAuthConfig: AuthConfig = {
  jwtSecret: "access-secret",
  jwtRefreshSecret: "refresh-secret",
  accessExpiresIn: "15m",
  refreshExpiresIn: "7d",
};

function authHeader() {
  const token = signAccessToken(
    { sub: "user-1", email: "ana@example.com" },
    fakeAuthConfig.jwtSecret,
    fakeAuthConfig.accessExpiresIn,
  );
  return `Bearer ${token}`;
}

const date = new Date("2026-12-06T00:00:00Z");

const project = {
  id: "project-1",
  userId: "user-1",
  name: "DevLib",
  description: null,
  createdAt: date,
  updatedAt: date,
};

function detail(name: string) {
  return {
    id: `library-${name}`,
    name,
    categoryId: null,
    notes: null,
    createdAt: date,
    updatedAt: date,
    ecosystem: "npm",
    packageName: name,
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

function fakeRepository(
  overrides: Partial<ProjectLibrariesRefreshRepository> = {},
): ProjectLibrariesRefreshRepository {
  return {
    findProjectById: vi.fn().mockResolvedValue(project),
    findLinkedLibrariesByProjectId: vi.fn().mockResolvedValue([
      {
        id: "library-react",
        name: "react",
        ecosystem: "npm",
        packageName: "react",
      },
      {
        id: "library-sumiu",
        name: "sumiu",
        ecosystem: "npm",
        packageName: "sumiu",
      },
    ]),
    findLibraryById: vi.fn(async (id: string) => detail(id.slice(8))),
    findLibraryByPackage: vi.fn(),
    updateLibraryPackage: vi.fn(async (id: string, data) => ({
      ...detail(id.slice(8)),
      ...data,
    })),
    ...overrides,
  };
}

function fakeNpm() {
  return {
    getPackage: vi.fn(async (name: string): Promise<NpmPackageInfo> => {
      if (name === "sumiu") throw new NpmPackageNotFoundError(name);
      return {
        name,
        latestVersion: "19.1.0",
        deprecated: null,
        description: null,
        license: null,
        homepageUrl: null,
        repositoryUrl: null,
        peerDependencies: [],
      };
    }),
  };
}

function refresh(
  repository: ProjectLibrariesRefreshRepository,
  npm = fakeNpm(),
  headers: Record<string, string> = { authorization: authHeader() },
) {
  const app = buildServer({
    projectLibrariesRefreshRepository: repository,
    npmProvider: npm,
    authConfig: fakeAuthConfig,
  });

  return app.inject({
    method: "POST",
    url: "/projects/project-1/libraries/refresh",
    headers,
  });
}

describe("POST /projects/:id/libraries/refresh", () => {
  it("responde 200 com o relatório por lib, inclusive com falhas", async () => {
    const response = await refresh(fakeRepository());

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      summary: { refreshed: 1, failed: 1 },
      items: [
        {
          libraryId: "library-react",
          name: "react",
          packageName: "react",
          status: "refreshed",
          latestVersion: "19.1.0",
          reason: null,
          error: null,
        },
        {
          libraryId: "library-sumiu",
          name: "sumiu",
          packageName: "sumiu",
          status: "failed",
          latestVersion: null,
          reason: "notFound",
          error: 'Pacote "sumiu" não encontrado no npm',
        },
      ],
    });
  });

  it("responde 200 com relatório vazio quando o projeto não tem lib vinculada", async () => {
    const npm = fakeNpm();
    const response = await refresh(
      fakeRepository({
        findLinkedLibrariesByProjectId: vi.fn().mockResolvedValue([]),
      }),
      npm,
    );

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({
      summary: { refreshed: 0, failed: 0 },
      items: [],
    });
    expect(npm.getPackage).not.toHaveBeenCalled();
  });

  it("responde 404 quando o projeto não existe ou é de outro usuário", async () => {
    const response = await refresh(
      fakeRepository({
        findProjectById: vi
          .fn()
          .mockResolvedValue({ ...project, userId: "user-2" }),
      }),
    );

    expect(response.statusCode).toBe(404);
    expect(response.json()).toEqual({ error: "Projeto não encontrado" });
  });

  it("responde 401 sem token", async () => {
    const repository = fakeRepository();

    const response = await refresh(repository, fakeNpm(), {});

    expect(response.statusCode).toBe(401);
    expect(repository.findProjectById).not.toHaveBeenCalled();
  });
});
