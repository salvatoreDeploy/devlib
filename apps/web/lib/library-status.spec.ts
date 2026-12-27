import { describe, expect, it } from "vitest";
import {
  catalogStatusTooltip,
  projectLibraryStatusTooltip,
  refreshReportMessages,
  statusLabel,
  statusPluralLabel,
} from "./library-status";
import type { RefreshProjectLibrariesReport } from "./api/projects";

describe("statusLabel", () => {
  it.each([
    ["up_to_date", "Atualizada"],
    ["outdated", "Desatualizada"],
    ["deprecated", "Depreciada"],
  ] as const)("%s → %s", (status, label) => {
    expect(statusLabel(status)).toBe(label);
  });
});

describe("statusPluralLabel", () => {
  it.each([
    ["up_to_date", "Atualizadas"],
    ["outdated", "Desatualizadas"],
    ["deprecated", "Depreciadas"],
  ] as const)("%s → %s", (status, label) => {
    expect(statusPluralLabel(status)).toBe(label);
  });
});

describe("projectLibraryStatusTooltip", () => {
  it("sem status não tem tooltip", () => {
    expect(
      projectLibraryStatusTooltip({
        status: null,
        version: "^1.0.0",
        latestVersion: "1.0.0",
      }),
    ).toBeNull();
  });

  it("atualizada mostra a versão usada e a mais recente (atraso de minor fica visível)", () => {
    expect(
      projectLibraryStatusTooltip({
        status: "up_to_date",
        version: "1.0.1",
        latestVersion: "1.88.0",
      }),
    ).toBe("usada 1.0.1 · mais recente 1.88.0");
  });

  it("desatualizada mostra a versão usada e a mais recente", () => {
    expect(
      projectLibraryStatusTooltip({
        status: "outdated",
        version: "^18.2.0",
        latestVersion: "19.1.0",
      }),
    ).toBe("usada ^18.2.0 · mais recente 19.1.0");
  });

  it("depreciada avisa o depreciado, a versão usada e a mais recente", () => {
    expect(
      projectLibraryStatusTooltip({
        status: "deprecated",
        version: "^2.88.0",
        latestVersion: "2.88.2",
      }),
    ).toBe("Pacote depreciado no npm — usada ^2.88.0 · mais recente 2.88.2");
  });

  it("depreciada sem versão no projeto mostra só a mais recente", () => {
    expect(
      projectLibraryStatusTooltip({
        status: "deprecated",
        version: null,
        latestVersion: "2.88.2",
      }),
    ).toBe("Pacote depreciado no npm — mais recente 2.88.2");
  });
});

describe("catalogStatusTooltip", () => {
  const outdatedProjects = [
    { id: "p-1", name: "Alfa", version: "^18.2.0" },
    { id: "p-2", name: "Beta", version: "~17.0.2" },
  ];

  it("sem status não tem tooltip", () => {
    expect(
      catalogStatusTooltip({
        status: null,
        latestVersion: null,
        outdatedProjects: [],
      }),
    ).toBeNull();
  });

  it("desatualizada lista os projetos atrás com a versão de cada um e a mais recente", () => {
    expect(
      catalogStatusTooltip({
        status: "outdated",
        latestVersion: "19.1.0",
        outdatedProjects,
      }),
    ).toBe(
      "Desatualizada em Alfa (^18.2.0), Beta (~17.0.2) — mais recente 19.1.0",
    );
  });

  it("atualizada mostra só a versão mais recente", () => {
    expect(
      catalogStatusTooltip({
        status: "up_to_date",
        latestVersion: "19.1.0",
        outdatedProjects: [],
      }),
    ).toBe("Atualizada nos seus projetos — mais recente 19.1.0");
  });

  it("depreciada avisa o depreciado e, se houver, os projetos atrás", () => {
    expect(
      catalogStatusTooltip({
        status: "deprecated",
        latestVersion: "2.88.2",
        outdatedProjects: [],
      }),
    ).toBe("Pacote depreciado no npm");
    expect(
      catalogStatusTooltip({
        status: "deprecated",
        latestVersion: "2.88.2",
        outdatedProjects: [{ id: "p-1", name: "Alfa", version: "^1.0.0" }],
      }),
    ).toBe("Pacote depreciado no npm · atrás em Alfa (^1.0.0)");
  });
});

describe("refreshReportMessages", () => {
  function report(
    items: Partial<RefreshProjectLibrariesReport["items"][number]>[],
  ): RefreshProjectLibrariesReport {
    const full = items.map((item, index) => ({
      libraryId: `l-${index}`,
      name: `lib-${index}`,
      packageName: `lib-${index}`,
      status: "refreshed" as const,
      latestVersion: "1.0.0",
      reason: null,
      error: null,
      ...item,
    }));
    return {
      summary: {
        refreshed: full.filter((item) => item.status === "refreshed").length,
        failed: full.filter((item) => item.status === "failed").length,
      },
      items: full,
    };
  }

  it("sem lib vinculada avisa que não há o que verificar", () => {
    expect(refreshReportMessages(report([]))).toEqual({
      summary: "Nenhuma biblioteca vinculada ao npm neste projeto.",
      failures: null,
    });
  });

  it("tudo certo: contagem no singular e no plural, sem falhas", () => {
    expect(refreshReportMessages(report([{}]))).toEqual({
      summary: "1 biblioteca verificada agora",
      failures: null,
    });
    expect(refreshReportMessages(report([{}, {}, {}]))).toEqual({
      summary: "3 bibliotecas verificadas agora",
      failures: null,
    });
  });

  it("lista as falhas com o motivo legível de cada uma", () => {
    expect(
      refreshReportMessages(
        report([
          {},
          { name: "left-pad", status: "failed", reason: "notFound" },
          { name: "zod", status: "failed", reason: "unavailable" },
        ]),
      ),
    ).toEqual({
      summary: "1 biblioteca verificada agora",
      failures:
        "2 falharam: left-pad (pacote não encontrado no npm), zod (npm indisponível)",
    });
  });

  it("uma falha usa o singular; motivos invalidName e unlinked também têm texto", () => {
    expect(
      refreshReportMessages(
        report([
          { name: "Meu Pacote", status: "failed", reason: "invalidName" },
        ]),
      ).failures,
    ).toBe("1 falhou: Meu Pacote (nome inválido para o npm)");
    expect(
      refreshReportMessages(
        report([{ name: "x", status: "failed", reason: "unlinked" }]),
      ).failures,
    ).toBe("1 falhou: x (desvinculada durante a verificação)");
  });

  it("nenhuma verificada com sucesso: o resumo diz 0", () => {
    expect(
      refreshReportMessages(
        report([{ name: "x", status: "failed", reason: "unavailable" }]),
      ).summary,
    ).toBe("0 bibliotecas verificadas agora");
  });
});
