"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Newspaper } from "lucide-react";
import { cn } from "@/lib/utils";

// Abas do painel /admin, mesmas pílulas das abas do projeto
// (docs/FRONTEND.md). "Usuários" entra junto com a tela dela.
const TABS = [{ label: "Artigos", icon: Newspaper, href: "/admin/articles" }];

export function AdminTabs() {
  const pathname = usePathname();

  return (
    <nav
      aria-label="Administração"
      className="flex gap-1.5 border-b border-border-faint px-10"
    >
      {TABS.map(({ label, icon: Icon, href }) => {
        // o editor (/admin/articles/...) fica dentro da aba
        const isActive = pathname === href || pathname.startsWith(`${href}/`);
        return (
          <Link
            key={href}
            href={href}
            aria-current={isActive ? "page" : undefined}
            className={cn(
              "flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[13.5px] font-medium",
              isActive
                ? "border border-input bg-chip-alt text-foreground"
                : "text-text-faint hover:text-foreground",
            )}
          >
            <Icon className="size-[15px]" aria-hidden="true" />
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
