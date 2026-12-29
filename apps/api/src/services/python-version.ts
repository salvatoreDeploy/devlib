// Leitura mínima de versões do Python (PEP 440), só o que o status por major
// precisa — ver docs/DECISIONS.md. Na dúvida, null: sem status, nunca chute.

// "5.2", "v5.2", "5.0rc1", "5.1.post1", "5.0.dev3", "2.4.0+cu118". Epoch
// ("1!2.0") fica de fora: a major sozinha não seria comparável
const VERSION =
  /^v?(\d+)(\.\d+)*([-_.]?(a|b|c|rc|alpha|beta|pre|preview)[-_.]?\d*)?(-\d+|[-_.]?(post|rev|r)[-_.]?\d*)?([-_.]?dev[-_.]?\d*)?(\+[a-z0-9]+([-_.][a-z0-9]+)*)?$/i;

const CLAUSE = /^(===|==|~=|!=|>=|<=|>|<)?\s*(.+)$/;

// não dizem qual é a menor versão aceita
const WITHOUT_LOWER_BOUND = ["<", "<=", "!="];

export function pythonMajor(version: string): number | null {
  const match = VERSION.exec(version.trim());
  return match ? Number(match[1]) : null;
}

// Major da menor versão aceita por um especificador ("==4.2.1", "~=4.2",
// ">=4.2,<5" ou a versão solta "5.2"). null sem limite inferior ("<5") ou se
// qualquer parte não for interpretável
export function minimumPythonMajor(specifier: string): number | null {
  let minimum: number | null = null;

  for (const clause of specifier.split(",")) {
    const match = CLAUSE.exec(clause.trim());
    if (!match) {
      return null;
    }
    const [, operator = "==", version] = match;
    // o curinga ("4.*") só existe com == e !=
    const acceptsWildcard = operator === "==" || operator === "!=";
    const major = pythonMajor(
      acceptsWildcard ? version.replace(/\.\*$/, "") : version,
    );
    if (major === null) {
      return null;
    }
    // as partes valem juntas (E): o maior limite inferior é o que conta
    if (!WITHOUT_LOWER_BOUND.includes(operator)) {
      minimum = Math.max(minimum ?? major, major);
    }
  }

  return minimum;
}
