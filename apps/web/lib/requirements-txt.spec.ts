import { describe, expect, it } from "vitest";
import { parseRequirementsTxt } from "./requirements-txt";

function parse(...lines: string[]) {
  const result = parseRequirementsTxt(lines.join("\n"));
  if (!result.ok) {
    throw new Error(`esperava sucesso, veio: ${result.error}`);
  }
  return result;
}

function parseError(text: string) {
  const result = parseRequirementsTxt(text);
  return result.ok ? null : result.error;
}

describe("parseRequirementsTxt", () => {
  describe("nome e versão", () => {
    it.each([
      ["Django==4.2.1", { name: "Django", version: "==4.2.1" }],
      ["requests", { name: "requests" }],
      ["django >= 4.2, < 5", { name: "django", version: ">=4.2,<5" }],
      ["flask~=3.0", { name: "flask", version: "~=3.0" }],
      ["numpy==1.*", { name: "numpy", version: "==1.*" }],
      ["numpy!=1.25.0,>=1.24", { name: "numpy", version: "!=1.25.0,>=1.24" }],
      ["torch===2.4.0+cu118", { name: "torch", version: "===2.4.0+cu118" }],
      ["zope.interface>4", { name: "zope.interface", version: ">4" }],
      // forma antiga, com parênteses
      ["django (>=4.2)", { name: "django", version: ">=4.2" }],
    ])("%s", (line, item) => {
      expect(parse(line)).toEqual({ ok: true, items: [item], unsupported: [] });
    });

    it("mantém a ordem e o nome como estão no arquivo", () => {
      expect(
        parse("Flask_SQLAlchemy==3.1", "aiohttp", "Django").items.map(
          (item) => item.name,
        ),
      ).toEqual(["Flask_SQLAlchemy", "aiohttp", "Django"]);
    });
  });

  describe("o que é ignorado", () => {
    it("linhas vazias, comentários, CRLF e BOM", () => {
      const result = parseRequirementsTxt(
        "\uFEFF# produção\r\n\r\ndjango==5.2  # LTS\r\n   # fim\r\n",
      );

      expect(result).toEqual({
        ok: true,
        items: [{ name: "django", version: "==5.2" }],
        unsupported: [],
      });
    });

    it("extras e marcadores de ambiente", () => {
      expect(
        parse(
          'uvicorn[standard]~=0.30; python_version >= "3.9"',
          "celery[redis, msgpack]",
          'pywin32 ; sys_platform == "win32"',
        ).items,
      ).toEqual([
        { name: "uvicorn", version: "~=0.30" },
        { name: "celery" },
        { name: "pywin32" },
      ]);
    });

    it("hashes, inclusive em linhas continuadas com barra (pip-compile)", () => {
      expect(
        parse(
          "flask==3.0.3 \\",
          "    --hash=sha256:aaa \\",
          "    --hash=sha256:bbb",
          "    # via -r requirements.in",
          "click==8.1.7 --hash=sha256:ccc",
        ),
      ).toEqual({
        ok: true,
        items: [
          { name: "flask", version: "==3.0.3" },
          { name: "click", version: "==8.1.7" },
        ],
        unsupported: [],
      });
    });

    it("opções do pip que não são bibliotecas", () => {
      expect(
        parse(
          "--index-url https://pypi.org/simple",
          "-i https://pypi.org/simple",
          "--extra-index-url=https://exemplo.com",
          "--no-binary :all:",
          "django",
        ),
      ).toEqual({ ok: true, items: [{ name: "django" }], unsupported: [] });
    });
  });

  describe("linhas não suportadas", () => {
    it.each([
      ["-r base.txt", "referência a outro arquivo"],
      ["--requirement=base.txt", "referência a outro arquivo"],
      ["-c limites.txt", "referência a outro arquivo"],
      ["-e .", "instalação em modo editável"],
      [
        "--editable git+https://github.com/a/b.git",
        "instalação em modo editável",
      ],
      [
        "git+https://github.com/django/django.git@main#egg=django",
        "instalação por URL, git ou caminho local",
      ],
      [
        "https://exemplo.com/pacote-1.0.tar.gz",
        "instalação por URL, git ou caminho local",
      ],
      [
        "pacote @ https://exemplo.com/pacote.whl",
        "instalação por URL, git ou caminho local",
      ],
      ["./libs/pacote", "instalação por URL, git ou caminho local"],
      ["../pacote", "instalação por URL, git ou caminho local"],
      ["libs/pacote.whl", "instalação por URL, git ou caminho local"],
      ["django 4.2", "formato não reconhecido"],
      ["django=4.2", "formato não reconhecido"],
      ["django==", "formato não reconhecido"],
      ["@types/node", "formato não reconhecido"],
      [
        `django${">=1.0,".repeat(20)}<5`,
        "versão longa demais (até 100 caracteres)",
      ],
    ])("%s", (line, reason) => {
      expect(parse("requests", line)).toEqual({
        ok: true,
        items: [{ name: "requests" }],
        unsupported: [{ line: 2, text: line, reason }],
      });
    });

    it("o número é o da primeira linha física, contando vazias e continuações", () => {
      expect(
        parse(
          "# comentário",
          "",
          "flask==3.0 \\",
          "  --hash=sha256:aaa",
          "-r base.txt  # comum",
        ).unsupported,
      ).toEqual([
        {
          line: 5,
          text: "-r base.txt",
          reason: "referência a outro arquivo",
        },
      ]);
    });
  });

  describe("pacote repetido", () => {
    it("com a mesma versão vira um item só, em qualquer grafia", () => {
      expect(parse("Flask_Login==0.6", "flask-login == 0.6")).toEqual({
        ok: true,
        items: [{ name: "Flask_Login", version: "==0.6" }],
        unsupported: [],
      });
    });

    it("com versões diferentes vale a primeira; as outras são listadas", () => {
      expect(
        parse(
          'numpy==1.26.4; python_version < "3.10"',
          'numpy==2.1.0; python_version >= "3.10"',
        ),
      ).toEqual({
        ok: true,
        items: [{ name: "numpy", version: "==1.26.4" }],
        unsupported: [
          {
            line: 2,
            text: 'numpy==2.1.0; python_version >= "3.10"',
            reason: "repetida com outra versão",
          },
        ],
      });
    });
  });

  describe("erro", () => {
    it.each(["", "  \n\n ", "\uFEFF"])("conteúdo vazio (%j)", (text) => {
      expect(parseError(text)).toBe(
        "O conteúdo está vazio — envie ou cole um requirements.txt.",
      );
    });

    it("só comentários e opções: nenhuma biblioteca encontrada", () => {
      expect(parseError("# nada aqui\n--index-url https://pypi.org")).toBe(
        "Nenhuma biblioteca encontrada no requirements.txt.",
      );
    });

    it("só linhas não suportadas: cita a primeira e o motivo", () => {
      expect(parseError("\n-r base.txt\n-e .")).toBe(
        'Nenhuma biblioteca encontrada no requirements.txt. Linha 2 ("-r base.txt"): referência a outro arquivo.',
      );
    });

    it("package.json colado por engano", () => {
      expect(parseError('{\n  "dependencies": { "react": "^19" }\n}')).toMatch(
        /^Nenhuma biblioteca encontrada/,
      );
    });
  });
});
