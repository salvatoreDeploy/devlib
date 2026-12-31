"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

const COPIED_FEEDBACK_MS = 2000;

type CodeBlockProps = {
  code: string;
  // rótulo acessível do botão de copiar; sem ele, o bloco não tem botão
  copyLabel?: string;
};

// Bloco de código/comando do docs/FRONTEND.md ("Blocos de código"): mono
// 12.5px, guardado como veio — indentação e quebras de linha preservadas;
// linha longa rola na horizontal e código longo rola na vertical (~15 linhas
// visíveis). Com várias linhas o copiar fica numa faixa acima, pro código usar
// a largura toda; com uma linha só, fica ao lado, compacto.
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

  const lineCount = code.replace(/\n$/, "").split("\n").length;
  const isMultiline = lineCount > 1;
  const copied = copyState === "copied";
  const icon = copied ? (
    <Check className="size-[13px] text-primary" aria-hidden="true" />
  ) : (
    <Copy className="size-[13px]" aria-hidden="true" />
  );
  const buttonProps = {
    type: "button" as const,
    "aria-label": copied ? "Copiado" : copyLabel,
    title: copied ? "Copiado" : copyLabel,
    onClick: copy,
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div
        className={cn(
          "overflow-hidden rounded-[8px] border border-border bg-surface-input",
          !isMultiline && "flex items-start gap-1",
        )}
      >
        {copyLabel && isMultiline && (
          <div className="flex items-center justify-between border-b border-border py-1 pr-1.5 pl-[13px]">
            <span className="text-[11.5px] text-text-faint">
              {lineCount} linhas
            </span>
            <button
              {...buttonProps}
              className="flex h-6 items-center gap-1.5 rounded-[6px] px-2 text-[12px] text-text-dim hover:bg-secondary hover:text-foreground"
            >
              {icon}
              {copied ? "Copiado" : "Copiar"}
            </button>
          </div>
        )}
        <pre className="max-h-[280px] min-w-0 flex-1 overflow-auto px-[13px] py-[11px] font-mono text-[12.5px] leading-[1.6] whitespace-pre text-text-muted">
          {code}
        </pre>
        {copyLabel && !isMultiline && (
          <button
            {...buttonProps}
            className="m-1.5 flex size-6 shrink-0 items-center justify-center rounded-[6px] text-text-fainter hover:bg-secondary hover:text-foreground"
          >
            {icon}
          </button>
        )}
      </div>
      {copyState === "error" && (
        <p className="text-xs text-destructive">Não foi possível copiar.</p>
      )}
    </div>
  );
}
