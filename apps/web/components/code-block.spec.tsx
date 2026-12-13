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

  it("código longo rola dentro do bloco (altura limitada), com o copiar fora da área que rola", () => {
    const longCode = Array.from({ length: 80 }, (_, i) => `linha ${i}`).join(
      "\n",
    );
    const { container } = render(
      <CodeBlock code={longCode} copyLabel="Copiar comando" />,
    );

    const pre = container.querySelector("pre");
    expect(pre?.className).toMatch(/max-h-\[280px\]/);
    expect(pre?.className).toMatch(/overflow-auto/);
    expect(
      pre?.contains(screen.getByRole("button", { name: "Copiar comando" })),
    ).toBe(false);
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
