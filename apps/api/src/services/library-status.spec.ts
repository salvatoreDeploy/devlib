import { describe, expect, it } from "vitest";
import {
  computeAssociationStatus,
  worstStatus,
  type LibraryStatus,
} from "./library-status";

describe("computeAssociationStatus", () => {
  it("é null quando a biblioteca não tem versão mais recente (sem vínculo ou nunca verificada)", () => {
    expect(
      computeAssociationStatus({
        version: "^18.2.0",
        latestVersion: null,
        ecosystem: "npm",
        deprecated: null,
      }),
    ).toBeNull();
  });

  it("é null quando não há vínculo, mesmo se houver mensagem de depreciação residual", () => {
    expect(
      computeAssociationStatus({
        version: null,
        latestVersion: null,
        ecosystem: "npm",
        deprecated: "use outra",
      }),
    ).toBeNull();
  });

  it("é deprecated quando o npm marca o pacote como depreciado", () => {
    expect(
      computeAssociationStatus({
        version: "^2.88.0",
        latestVersion: "2.88.2",
        ecosystem: "npm",
        deprecated: "request has been deprecated",
      }),
    ).toBe("deprecated");
  });

  it("é deprecated mesmo sem versão no projeto (a depreciação é do pacote)", () => {
    expect(
      computeAssociationStatus({
        version: null,
        latestVersion: "2.88.2",
        ecosystem: "npm",
        deprecated: "request has been deprecated",
      }),
    ).toBe("deprecated");
  });

  it("é null quando o projeto não informa versão", () => {
    expect(
      computeAssociationStatus({
        version: null,
        latestVersion: "19.0.0",
        ecosystem: "npm",
        deprecated: null,
      }),
    ).toBeNull();
  });

  it.each(["latest", "workspace:*", "github:user/repo", "*", "abc", ""])(
    "é null quando a versão do projeto não é interpretável (%s)",
    (version) => {
      expect(
        computeAssociationStatus({
          version,
          latestVersion: "19.0.0",
          ecosystem: "npm",
          deprecated: null,
        }),
      ).toBeNull();
    },
  );

  it("é null quando a versão mais recente gravada não é semver válida", () => {
    expect(
      computeAssociationStatus({
        version: "^18.2.0",
        latestVersion: "não-semver",
        ecosystem: "npm",
        deprecated: null,
      }),
    ).toBeNull();
  });

  it.each([
    ["^18.2.0", "19.0.0"],
    ["~17.0.2", "19.1.0"],
    ["18.2.0", "19.0.0"],
    [">=16", "19.0.0"],
    ["16.x", "18.0.0"],
  ])(
    "é outdated quando a major mínima de %s está abaixo de %s",
    (version, latest) => {
      expect(
        computeAssociationStatus({
          version,
          latestVersion: latest,
          ecosystem: "npm",
          deprecated: null,
        }),
      ).toBe("outdated");
    },
  );

  it.each([
    ["^19.0.0", "19.2.1"],
    ["19.2.1", "19.2.1"],
    ["~19.1.0", "19.2.0"],
    ["^20.0.0-rc.1", "19.2.0"],
  ])(
    "é up_to_date quando a major mínima de %s não está abaixo de %s",
    (version, latest) => {
      expect(
        computeAssociationStatus({
          version,
          latestVersion: latest,
          ecosystem: "npm",
          deprecated: null,
        }),
      ).toBe("up_to_date");
    },
  );

  it("compara só a major em pacotes 0.x (0.5 contra 0.9 fica up_to_date)", () => {
    expect(
      computeAssociationStatus({
        version: "^0.5.0",
        latestVersion: "0.9.0",
        ecosystem: "npm",
        deprecated: null,
      }),
    ).toBe("up_to_date");
  });
});

describe("computeAssociationStatus — PyPI", () => {
  function pypiStatus(
    version: string | null,
    latestVersion: string | null = "5.2",
    deprecated: string | null = null,
  ) {
    return computeAssociationStatus({
      ecosystem: "pypi",
      version,
      latestVersion,
      deprecated,
    });
  }

  it.each(["==4.2.1", "~=4.2", ">=4.2,<5", "4.2", "==4.*", ">4"])(
    "é outdated quando a major mínima de %s está abaixo de 5.2",
    (version) => {
      expect(pypiStatus(version)).toBe("outdated");
    },
  );

  it.each(["5.2", ">=5", "5.0rc1", "5.1.post1", "~=6.0"])(
    "é up_to_date quando a major mínima de %s não está abaixo de 5.2",
    (version) => {
      expect(pypiStatus(version)).toBe("up_to_date");
    },
  );

  it.each([null, "", "*", "<5", "!=4.1", "^4.2", "latest"])(
    "é null sem limite inferior ou sem versão interpretável (%s)",
    (version) => {
      expect(pypiStatus(version)).toBeNull();
    },
  );

  it("é null sem versão mais recente ou quando ela não é interpretável", () => {
    expect(pypiStatus("==4.2", null)).toBeNull();
    expect(pypiStatus("==4.2", "não-é-versão")).toBeNull();
  });

  it("depreciada vence, mesmo sem versão no projeto", () => {
    expect(pypiStatus(null, "5.2", "inativo")).toBe("deprecated");
    expect(pypiStatus("==4.2", "5.2", "inativo")).toBe("deprecated");
  });

  it("compara só a major em pacotes 0.x", () => {
    expect(pypiStatus("==0.5", "0.9")).toBe("up_to_date");
  });

  it("a sintaxe do Python não vale pra bibliotecas npm", () => {
    expect(
      computeAssociationStatus({
        ecosystem: "npm",
        version: "==4.2.1",
        latestVersion: "5.2.0",
        deprecated: null,
      }),
    ).toBeNull();
  });
});

describe("worstStatus", () => {
  it("é null sem nenhum status", () => {
    expect(worstStatus([])).toBeNull();
    expect(worstStatus([null, null])).toBeNull();
  });

  it.each<[LibraryStatus | null, (LibraryStatus | null)[]]>([
    ["up_to_date", [null, "up_to_date"]],
    ["outdated", ["up_to_date", "outdated", null]],
    ["deprecated", ["outdated", "deprecated", "up_to_date"]],
  ])("é %s em %j", (expected, statuses) => {
    expect(worstStatus(statuses)).toBe(expected);
  });
});
