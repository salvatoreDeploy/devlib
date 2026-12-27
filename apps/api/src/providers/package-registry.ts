// Contrato comum dos providers de registries (npm, PyPI): o formato dos
// metadados que o banco guarda e os erros que services e rotas tratam sem
// saber de qual registry vieram.

export type Ecosystem = "npm" | "pypi";

export type PackagePeerDependency = {
  packageName: string;
  versionRange: string;
  optional: boolean;
};

export type PackageInfo = {
  // nome canônico no registry — é o que o vínculo grava
  name: string;
  latestVersion: string;
  // mensagem de depreciação; null = não depreciado
  deprecated: string | null;
  description: string | null;
  license: string | null;
  homepageUrl: string | null;
  repositoryUrl: string | null;
  // sugestões de pacotes complementares; [] sem peers (sempre no PyPI)
  peerDependencies: PackagePeerDependency[];
};

export type PackageProvider = {
  getPackage(name: string): Promise<PackageInfo>;
};

export type PackageProviders = Record<Ecosystem, PackageProvider>;

export class InvalidPackageNameError extends Error {}
export class PackageNotFoundError extends Error {}
export class RegistryUnavailableError extends Error {}

export function nonEmptyString(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

// só links http(s) entram no banco (nunca javascript:, file:, etc.)
export function httpUrl(value: string | null): string | null {
  if (!value) {
    return null;
  }
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:"
      ? url.href
      : null;
  } catch {
    return null;
  }
}
