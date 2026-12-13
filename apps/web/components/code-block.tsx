"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";

const COPIED_FEEDBACK_MS = 2000;

type CodeBlockProps = {
  code: string;
  // rótulo acessível do botão de copiar; sem ele, o bloco não tem botão
  copyLabel?: string;
};

// Bloco de código/comando do docs/FRONTEND.md ("Blocos de código"): mono
// 12.5px, guardado como veio — indentação e quebras de linha preservadas;
// linha longa rola na horizontal e código longo rola na vertical (~15
// linhas visíveis), com o copiar fixo fora da área que rola.
export function CodeBlock({ code, copyLabel }: CodeBlockProps) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "error">(
    "idle",
  );
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  async function copy() {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    try {
      await navigator.clipboard.writeText(code);
      setCopyState("copied");
      timeoutRef.current = setTimeout(
        () => setCopyState("idle"),
        COPIED_FEEDBACK_MS,
      );
    } catch {
      // sem permissão ou contexto inseguro (http fora de localhost)
      setCopyState("error");
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-start gap-1 rounded-[8px] border border-border bg-surface-input">
        <pre className="max-h-[280px] min-w-0 flex-1 overflow-auto px-[13px] py-[11px] font-mono text-[12.5px] leading-[1.6] whitespace-pre text-muted-foreground">
          {code}
        </pre>
        {copyLabel && (
          <button
            type="button"
            aria-label={copyState === "copied" ? "Copiado" : copyLabel}
            title={copyState === "copied" ? "Copiado" : copyLabel}
            onClick={copy}
            className="m-1.5 flex size-6 shrink-0 items-center justify-center rounded-[6px] text-text-fainter hover:bg-secondary hover:text-foreground"
          >
            {copyState === "copied" ? (
              <Check className="size-[13px] text-primary" />
            ) : (
              <Copy className="size-[13px]" />
            )}
          </button>
        )}
      </div>
      {copyState === "error" && (
        <p className="text-xs text-destructive">Não foi possível copiar.</p>
      )}
    </div>
  );
}
