"use client";

import { useEffect, useState } from "react";
import { getAccessToken } from "./auth-storage";

/**
 * null = ainda não sabe: a sessão fica no localStorage, que só existe no
 * navegador. Quem chama não deve tratar null como "sem sessão", senão a tela
 * de visitante pisca pra quem está logado.
 */
export function useHasSession(): boolean | null {
  const [hasSession, setHasSession] = useState<boolean | null>(null);

  useEffect(() => {
    setHasSession(Boolean(getAccessToken()));
  }, []);

  return hasSession;
}
