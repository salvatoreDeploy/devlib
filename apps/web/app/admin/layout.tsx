"use client";

import type { ReactNode } from "react";
import { AdminTabs } from "@/components/admin-tabs";
import { Header } from "@/components/header";
import { Button } from "@/components/ui/button";
import type { UserRole } from "../../lib/api/users";
import { useRequireRole } from "../../lib/use-require-role";

const PANEL_ROLES: UserRole[] = ["author", "admin"];

export default function AdminLayout({ children }: { children: ReactNode }) {
  const { status, retry } = useRequireRole(PANEL_ROLES);

  if (status === "checking") {
    return null;
  }

  if (status === "error") {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background">
        <p role="alert" className="text-[13px] text-destructive">
          Não foi possível conferir seu acesso.
        </p>
        <Button variant="outline" onClick={retry}>
          Tentar novamente
        </Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header sectionLabel="Administração" />
      <AdminTabs />
      {children}
    </div>
  );
}
