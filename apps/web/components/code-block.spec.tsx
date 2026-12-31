import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CodeBlock } from "./code-block";

const SNIPPET =
  'import { Pool } from "pg";\n\nconst pool = new Pool({\n  max: 10,\n});';

describe("CodeBlock", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("mostra o código como veio, preservando indentação e quebras de linha", () => {
    const { container } = render(<CodeBlock code={SNIPPET} />);

    const pre = container.querySelector("pre");
    expect(pre).not.toBeNull();
    expect(pre?.textContent).toBe(SNIPPET);
  });

  it("código longo rola dentro do bloco (altura limitada)", () => {
    const longCode = Array.from({ length: 80 }, (_, i) => `linha ${i}`).join(
      "\n",
    );
    const { container } = render(
      <CodeBlock code={longCode} copyLabel="Copiar comando" />,
    );

    const pre = container.querySelector("pre");
    expect(pre?.className).toMatch(/max-h-\[280px\]/);
    expect(pre?.className).toMatch(/overflow-auto/);
  });

  it("com várias linhas, o copiar fica numa faixa acima do código, com o número de linhas", () => {
    const { container } = render(
      <CodeBlock code={SNIPPET} copyLabel="Copiar db.ts" />,
    );

    const pre = container.querySelector("pre")!;
    const button = screen.getByRole("button", { name: "Copiar db.ts" });
    expect(screen.getByText("5 linhas")).not.toBeNull();
    expect(button.textContent).toBe("Copiar");
    // faixa antes do código, e não coluna ao lado: o <pre> usa toda a largura
    expect(
      button.compareDocumentPosition(pre) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(button.parentElement?.contains(pre)).toBe(false);
  });

  it("a quebra de linha no fim do arquivo não conta como linha", () => {
    render(<CodeBlock code={"a\nb\n"} copyLabel="Copiar arquivo" />);

    expect(screen.getByText("2 linhas")).not.toBeNull();
  });

  it.each(["npm i zod", "npm i zod\n"])(
    "com uma linha só (%j), fica compacto: sem faixa, copiar só com o ícone",
    (code) => {
      render(<CodeBlock code={code} copyLabel="Copiar comando" />);

      expect(screen.queryByText(/linhas?$/)).toBeNull();
      expect(
        screen.getByRole("button", { name: "Copiar comando" }).textContent,
      ).toBe("");
    },
  );

  it("sem copyLabel não mostra a faixa, mesmo com várias linhas", () => {
    render(<CodeBlock code={SNIPPET} />);

    expect(screen.queryByText("5 linhas")).toBeNull();
  });

  it("sem copyLabel não mostra o botão de copiar", () => {
    render(<CodeBlock code="npm i zod" />);

    expect(screen.queryByRole("button")).toBeNull();
  });

  it("copiar grava o código na área de transferência e confirma com 'Copiado'", async () => {
    const user = userEvent.setup();
    render(<CodeBlock code={SNIPPET} copyLabel="Copiar configuração básica" />);

    await user.click(
      screen.getByRole("button", { name: "Copiar configuração básica" }),
    );

    expect(await navigator.clipboard.readText()).toBe(SNIPPET);
    expect(screen.getByRole("button", { name: "Copiado" })).not.toBeNull();
  });

  it("a confirmação some depois de ~2s e o botão volta ao rótulo original", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(<CodeBlock code="npm i zod" copyLabel="Copiar comando" />);

    await user.click(screen.getByRole("button", { name: "Copiar comando" }));
    expect(screen.getByRole("button", { name: "Copiado" })).not.toBeNull();

    await vi.advanceTimersByTimeAsync(2000);

    expect(
      screen.getByRole("button", { name: "Copiar comando" }),
    ).not.toBeNull();
  });

  it("avisa quando a área de transferência recusa a cópia", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
      new Error("NotAllowedError"),
    );
    render(<CodeBlock code="npm i zod" copyLabel="Copiar comando" />);

    await user.click(screen.getByRole("button", { name: "Copiar comando" }));

    expect(await screen.findByText("Não foi possível copiar.")).not.toBeNull();
    expect(screen.queryByRole("button", { name: "Copiado" })).toBeNull();
  });
});
