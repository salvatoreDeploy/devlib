"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import { getCurrentUser, type UserRole } from "./api/users";
import { useRequireAuth } from "./use-require-auth";

export type RequireRoleResult = {
  // checking também cobre quem está sendo redirecionado
  status: "checking" | "allowed" | "error";
  retry: () => void;
};

// Sem sessão, vai pro /login; com sessão e papel fora da lista, pra Home. É só
// a navegação: quem protege os dados é a API, que confere o papel no banco.
export function useRequireRole(roles: UserRole[]): RequireRoleResult {
  const router = useRouter();
  const isAuthenticated = useRequireAuth();
  const profileQuery = useQuery({
    queryKey: ["currentUser"],
    queryFn: getCurrentUser,
    enabled: isAuthenticated,
    // a tela fica vazia enquanto confere: melhor avisar logo e deixar tentar
    retry: false,
  });

  const role = profileQuery.data?.role;
  const isAllowed = role !== undefined && roles.includes(role);
  const isDenied = role !== undefined && !isAllowed;

  useEffect(() => {
    if (isDenied) {
      router.replace("/");
    }
  }, [isDenied, router]);

  let status: RequireRoleResult["status"] = "checking";
  if (isAuthenticated && isAllowed) {
    status = "allowed";
  } else if (role === undefined && profileQuery.isError) {
    status = "error";
  }

  return { status, retry: () => void profileQuery.refetch() };
}
