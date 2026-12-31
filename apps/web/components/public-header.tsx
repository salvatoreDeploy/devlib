import Link from "next/link";
import { Plus } from "lucide-react";
import { Brand } from "@/components/brand";
import { Button } from "@/components/ui/button";

// Âncoras das seções da landing (`/`). Métricas, API e Blog, que estão no
// `.pen`, só entram quando as telas existirem.
const NAV_ITEMS = [
  { label: "Produto", href: "/#produto" },
  { label: "Bibliotecas", href: "/#bibliotecas" },
];

export function PublicHeader() {
  return (
    <header className="flex flex-wrap items-center justify-between gap-4 px-5 py-6 md:px-12">
      <Link href="/">
        <Brand />
      </Link>

      <nav
        aria-label="Principal"
        className="hidden items-center gap-[22px] md:flex"
      >
        {NAV_ITEMS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="text-[13px] font-medium text-text-faint hover:text-foreground"
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-[9px]">
        <Button asChild variant="outline">
          <Link href="/login">Entrar</Link>
        </Button>
        <Button asChild>
          <Link href="/register">
            <Plus />
            Criar conta
          </Link>
        </Button>
      </div>
    </header>
  );
}
