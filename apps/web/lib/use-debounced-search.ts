"use client";

import { useEffect, useRef, useState } from "react";

// Campo de busca aplicada no servidor: o texto responde na hora (estado local),
// mas a busca só sai SEARCH_DEBOUNCE_MS depois da última tecla.

export const SEARCH_DEBOUNCE_MS = 300;

export function useDebouncedSearch(
  value: string,
  onSearch: (value: string) => void,
): [string, (value: string) => void] {
  const [text, setText] = useState(value);
  const lastSent = useRef(value);
  // onSearch muda a cada render da página: o debounce lê sempre o mais
  // recente pelo ref, sem reiniciar o timer
  const onSearchRef = useRef(onSearch);
  useEffect(() => {
    onSearchRef.current = onSearch;
  });

  // mudança de fora (Limpar filtros, Voltar do navegador): o campo acompanha
  useEffect(() => {
    if (value !== lastSent.current) {
      lastSent.current = value;
      setText(value);
    }
  }, [value]);

  useEffect(() => {
    if (text === lastSent.current) {
      return;
    }
    const timer = setTimeout(() => {
      lastSent.current = text;
      onSearchRef.current(text);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text]);

  return [text, setText];
}
