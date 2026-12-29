import type {
  LibraryCompanionPackage,
  LibraryPackage,
  LibraryPeerDependency,
} from "./api/libraries";

// Pacotes complementares no detalhe e no modo edição da biblioteca (Sprint 6)

// forma que o form pai precisa ter pra usar <LibraryCompanionPackagesFields />
export type LibraryCompanionPackagesFormValues = {
  companionPackages: LibraryCompanionPackage[];
};

// "Instalação" do detalhe: produção junto com o pacote vinculado; dev numa
// segunda linha (null sem nenhum dev). Ordem da lista salva. No PyPI, só o
// pacote: complementares são do npm
export function installCommands(
  pkg: Pick<LibraryPackage, "ecosystem" | "name">,
  companions: LibraryCompanionPackage[],
): { dependencies: string; devDependencies: string | null } {
  if (pkg.ecosystem === "pypi") {
    return { dependencies: `pip install ${pkg.name}`, devDependencies: null };
  }

  const names = (dev: boolean) =>
    companions
      .filter((companion) => companion.dev === dev)
      .map((companion) => companion.packageName);
  const dev = names(true);

  return {
    dependencies: ["npm i", pkg.name, ...names(false)].join(" "),
    devDependencies: dev.length > 0 ? ["npm i -D", ...dev].join(" ") : null,
  };
}

// a lista do form difere da salva? (só então vale o PUT)
export function companionPackagesChanged(
  saved: LibraryCompanionPackage[],
  current: LibraryCompanionPackage[],
) {
  return (
    saved.length !== current.length ||
    saved.some(
      (companion, index) =>
        companion.packageName !== current[index].packageName ||
        companion.dev !== current[index].dev,
    )
  );
}

// peers do npm que ainda não estão na lista (nem são o próprio pacote) — a
// API devolve a lista crua, o filtro é daqui
export function pendingPeerSuggestions(
  peers: LibraryPeerDependency[] | null,
  companions: LibraryCompanionPackage[],
  linkedPackageName: string,
): LibraryPeerDependency[] {
  if (!peers) return [];
  const taken = new Set([
    linkedPackageName,
    ...companions.map((companion) => companion.packageName),
  ]);
  return peers.filter((peer) => !taken.has(peer.packageName));
}
