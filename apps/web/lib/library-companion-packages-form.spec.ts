import { describe, expect, it } from "vitest";
import {
  companionPackagesChanged,
  installCommands,
  pendingPeerSuggestions,
} from "./library-companion-packages-form";

describe("installCommands", () => {
  it("sem complementares: só o npm i do pacote vinculado", () => {
    expect(
      installCommands({ ecosystem: "npm", name: "drizzle-orm" }, []),
    ).toEqual({
      dependencies: "npm i drizzle-orm",
      devDependencies: null,
    });
  });

  it("junta os de produção no npm i e os dev num npm i -D, na ordem da lista", () => {
    expect(
      installCommands({ ecosystem: "npm", name: "drizzle-orm" }, [
        { packageName: "pg", dev: false },
        { packageName: "drizzle-kit", dev: true },
        { packageName: "dotenv", dev: false },
        { packageName: "@types/pg", dev: true },
      ]),
    ).toEqual({
      dependencies: "npm i drizzle-orm pg dotenv",
      devDependencies: "npm i -D drizzle-kit @types/pg",
    });
  });

  it("só dev: o pacote vinculado continua sozinho no npm i", () => {
    expect(
      installCommands({ ecosystem: "npm", name: "vitest" }, [
        { packageName: "@vitest/ui", dev: true },
      ]),
    ).toEqual({
      dependencies: "npm i vitest",
      devDependencies: "npm i -D @vitest/ui",
    });
  });

  it("PyPI: pip install do pacote vinculado", () => {
    expect(installCommands({ ecosystem: "pypi", name: "django" }, [])).toEqual({
      dependencies: "pip install django",
      devDependencies: null,
    });
  });
});

describe("companionPackagesChanged", () => {
  const saved = [
    { packageName: "pg", dev: false },
    { packageName: "drizzle-kit", dev: true },
  ];

  it("mesma lista: sem mudança", () => {
    expect(companionPackagesChanged(saved, [...saved])).toBe(false);
  });

  it.each([
    ["um a mais", [...saved, { packageName: "dotenv", dev: false }]],
    ["um a menos", [saved[0]]],
    ["dev trocado", [saved[0], { packageName: "drizzle-kit", dev: false }]],
    ["ordem trocada", [saved[1], saved[0]]],
  ])("%s: mudou", (_case, current) => {
    expect(companionPackagesChanged(saved, current)).toBe(true);
  });
});

describe("pendingPeerSuggestions", () => {
  const peers = [
    { packageName: "react", versionRange: "^19", optional: false },
    { packageName: "react-dom", versionRange: "^19", optional: false },
    { packageName: "@types/react", versionRange: "*", optional: true },
  ];

  it("tira os peers que já estão na lista, mantendo a ordem do npm", () => {
    expect(
      pendingPeerSuggestions(
        peers,
        [{ packageName: "react", dev: false }],
        "x",
      ),
    ).toEqual([peers[1], peers[2]]);
  });

  it("tira o próprio pacote vinculado", () => {
    expect(
      pendingPeerSuggestions(peers, [], "react-dom").map(
        (peer) => peer.packageName,
      ),
    ).toEqual(["react", "@types/react"]);
  });

  it("peers nunca verificados (null) não sugerem nada", () => {
    expect(pendingPeerSuggestions(null, [], "x")).toEqual([]);
  });
});
