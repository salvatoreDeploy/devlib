// Parser de requirements.txt (arquivo ou texto colado) pra importação de
// bibliotecas no projeto. Puro, como o de package.json: gera a lista que vai
// pra POST /projects/:id/libraries/import com ecosystem "pypi". Linha que não
// vira biblioteca não derruba o resto: volta em `unsupported`, com o motivo.

export type RequirementsTxtItem = {
  name: string;
  // com o operador, sem espaços ("==4.2.1", ">=4.2,<5"); ausente = sem versão
  version?: string;
};

export type UnsupportedRequirement = {
  // primeira linha física, a que aparece no editor
  line: number;
  text: string;
  reason: string;
};

export type ParseRequirementsTxtResult =
  | {
      ok: true;
      items: RequirementsTxtItem[];
      unsupported: UnsupportedRequirement[];
    }
  | { ok: false; error: string };

// mesmo limite da rota da API: acima disso ela recusaria a lista inteira
const MAX_VERSION_LENGTH = 100;

const REASONS = {
  otherFile: "referência a outro arquivo",
  editable: "instalação em modo editável",
  location: "instalação por URL, git ou caminho local",
  repeated: "repetida com outra versão",
  versionTooLong: `versão longa demais (até ${MAX_VERSION_LENGTH} caracteres)`,
  unknown: "formato não reconhecido",
};

const OTHER_FILE_OPTION = /^(-r|-c|--requirement|--constraint)(?![a-z-])/;
const EDITABLE_OPTION = /^(-e|--editable)(?![a-z-])/;

// "pacote @ https://…", "git+https://…", "file:…", "./x", "/x", "libs/x.whl"
const LOCATION =
  /^[\w.-]+(\s*\[[^\]]*\])?\s*@\s*\S|^[a-z][a-z+]*:\/\/|^file:|^\.{1,2}$|^[^\s@"'{}]*\/|\.(whl|zip|tar\.gz)$/i;

// nome (PEP 508), extras opcionais e o resto (versões)
const REQUIREMENT =
  /^([a-z0-9](?:[a-z0-9._-]*[a-z0-9])?)\s*(?:\[[^\]]*\])?\s*(.*)$/i;
const VERSION_CLAUSE = /^(===|==|~=|!=|>=|<=|>|<)[a-z0-9][a-z0-9.!+*_-]*$/i;

type LogicalLine = { line: number; text: string };

// junta as linhas continuadas com "\" e tira comentários e vazias
function logicalLines(text: string): LogicalLine[] {
  const lines: LogicalLine[] = [];
  let pending: LogicalLine | null = null;

  for (const [index, raw] of text.split(/\r\n|\r|\n/).entries()) {
    const current: LogicalLine = pending ?? { line: index + 1, text: "" };
    const isComment = raw.trimStart().startsWith("#");
    const continues = !isComment && raw.trimEnd().endsWith("\\");
    current.text += ` ${continues ? raw.trimEnd().slice(0, -1) : raw}`;
    pending = continues ? current : null;
    if (!continues) {
      lines.push(current);
    }
  }
  if (pending) {
    lines.push(pending);
  }

  return lines
    .map(({ line, text }) => ({
      line,
      // "#" só começa comentário depois de espaço (senão é parte de uma URL)
      text: text.replace(/\s#.*$/, "").trim(),
    }))
    .filter(({ text }) => text !== "");
}

// mesma normalização do PyPI (PEP 503): grafias do mesmo pacote
function packageKey(name: string): string {
  return name.replace(/[-_.]+/g, "-").toLowerCase();
}

function parseRequirement(text: string): RequirementsTxtItem | string {
  // marcador de ambiente ("; python_version >= …") não faz parte da lib
  const requirement = text.split(";")[0].trim();
  if (LOCATION.test(requirement)) {
    return REASONS.location;
  }

  const match = REQUIREMENT.exec(requirement);
  if (!match) {
    return REASONS.unknown;
  }
  const [, name, rest] = match;
  // forma antiga: "django (>=4.2)"
  const specifier = rest.replace(/^\((.*)\)$/, "$1").trim();
  if (!specifier) {
    return { name };
  }

  const clauses = specifier
    .split(",")
    .map((clause) => clause.trim().replace(/^([=~!<>]+)\s+/, "$1"));
  if (!clauses.every((clause) => VERSION_CLAUSE.test(clause))) {
    return REASONS.unknown;
  }

  const version = clauses.join(",");
  return version.length > MAX_VERSION_LENGTH
    ? REASONS.versionTooLong
    : { name, version };
}

export function parseRequirementsTxt(text: string): ParseRequirementsTxtResult {
  // trim() também remove o BOM; aqui só pra checar vazio, porque cortar as
  // linhas do começo mudaria a numeração
  if (!text.trim()) {
    return {
      ok: false,
      error: "O conteúdo está vazio — envie ou cole um requirements.txt.",
    };
  }

  const byPackage = new Map<string, RequirementsTxtItem>();
  const unsupported: UnsupportedRequirement[] = [];

  for (const logical of logicalLines(text.replace(/^\uFEFF/, ""))) {
    const { line } = logical;

    if (logical.text.startsWith("-")) {
      const reason = OTHER_FILE_OPTION.test(logical.text)
        ? REASONS.otherFile
        : EDITABLE_OPTION.test(logical.text)
          ? REASONS.editable
          : null;
      // as outras opções do pip (--index-url…) não são bibliotecas
      if (reason) {
        unsupported.push({ line, text: logical.text, reason });
      }
      continue;
    }

    // opções da própria linha ("--hash=sha256:…")
    const requirement = logical.text.replace(/\s--[a-z].*$/, "").trim();
    const parsed = parseRequirement(requirement);
    if (typeof parsed === "string") {
      unsupported.push({ line, text: requirement, reason: parsed });
      continue;
    }

    const key = packageKey(parsed.name);
    const first = byPackage.get(key);
    if (!first) {
      byPackage.set(key, parsed);
    } else if (first.version !== parsed.version) {
      unsupported.push({ line, text: requirement, reason: REASONS.repeated });
    }
  }

  if (byPackage.size === 0) {
    const [first] = unsupported;
    const detail = first
      ? ` Linha ${first.line} ("${first.text}"): ${first.reason}.`
      : "";
    return {
      ok: false,
      error: `Nenhuma biblioteca encontrada no requirements.txt.${detail}`,
    };
  }

  return { ok: true, items: [...byPackage.values()], unsupported };
}
