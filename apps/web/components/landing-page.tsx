"use client";

import { useEffect } from "react";
import Link from "next/link";
import { BookOpen, Check, Folder, TriangleAlert } from "lucide-react";
import { LibraryStatusBadge } from "@/components/library-status-badge";
import { PublicHeader } from "@/components/public-header";
import { Button } from "@/components/ui/button";
import type { LibraryStatus } from "../lib/api/projects";

// Dados fixos, só ilustrativos: a landing não consulta a API.
const EXAMPLE_LIBRARIES: {
  name: string;
  version: string;
  status: LibraryStatus;
}[] = [
  { name: "drizzle-orm", version: "0.31.2", status: "up_to_date" },
  { name: "tailwind css", version: "3.4.4", status: "outdated" },
  { name: "moment", version: "2.29.4", status: "deprecated" },
  { name: "zod", version: "4.1.0", status: "up_to_date" },
];

const FEATURES = [
  {
    icon: Folder,
    title: "Catálogo por projeto",
    description: "Veja quais libs cada projeto usa, com versão e categoria.",
  },
  {
    icon: TriangleAlert,
    title: "Risco de versão",
    description:
      "Identifique libs desatualizadas e depreciadas em cada projeto.",
  },
  {
    icon: BookOpen,
    title: "Decisão documentada",
    description:
      "Guarde instalação, documentação e notas técnicas em um só lugar.",
  },
];

export function LandingPage() {
  // A landing só monta depois de checar a sessão, quando o navegador já
  // desistiu de achar a âncora da URL (ex: /#produto vindo do blog).
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) {
      document.getElementById(id)?.scrollIntoView();
    }
  }, []);

  return (
    <div className="min-h-screen bg-background">
      <PublicHeader />

      <main>
        <section className="flex flex-col gap-10 px-5 pt-10 pb-14 md:px-12 lg:flex-row lg:items-center lg:justify-between lg:gap-[54px] lg:pt-[72px]">
          <div className="flex flex-col items-start gap-[22px] lg:max-w-[770px] lg:flex-1">
            <span className="flex items-center gap-2 rounded-full border border-input bg-brand-bg px-2.5 py-[5px] font-mono text-[11px] font-semibold tracking-[0.06em] text-primary">
              <span
                className="size-[7px] rounded-full bg-primary"
                aria-hidden="true"
              />
              CATÁLOGO DE BIBLIOTECAS
            </span>
            <h1 className="text-[36px] leading-[1.05] font-bold tracking-[-0.035em] text-foreground md:text-[46px] xl:text-[58px] xl:leading-[1.02]">
              Organize as bibliotecas que sustentam seus projetos.
            </h1>
            <p className="max-w-[650px] text-[16px] leading-[1.7] text-muted-foreground">
              O DevLib centraliza versões, categorias, comandos de instalação,
              documentação e a nota técnica do porquê cada lib foi escolhida.
              Menos conhecimento perdido, mais decisões rastreáveis.
            </p>
            <div className="flex flex-wrap gap-2.5">
              <Button asChild>
                <Link href="/register">
                  <Check />
                  Começar agora
                </Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/login">Já tenho conta</Link>
              </Button>
            </div>
          </div>

          <div
            id="bibliotecas"
            className="w-full scroll-mt-6 overflow-hidden rounded-[16px] border border-input bg-card lg:w-[440px] lg:shrink-0 xl:w-[520px]"
          >
            <div className="flex items-center justify-between border-b border-border-faint px-[18px] py-4">
              <span className="text-[13px] font-semibold text-secondary-foreground">
                DevLib App / Bibliotecas
              </span>
              <span className="rounded-full bg-brand-bg px-2 py-[3px] font-mono text-[10px] font-semibold text-primary">
                EXEMPLO
              </span>
            </div>
            <ul className="flex flex-col gap-3 p-[18px]">
              {EXAMPLE_LIBRARIES.map((library) => (
                <li
                  key={library.name}
                  className="flex items-center justify-between gap-3 rounded-[10px] border border-border bg-surface-input p-3"
                >
                  <div className="flex flex-col gap-0.5">
                    <span className="text-[13.5px] font-semibold text-foreground">
                      {library.name}
                    </span>
                    <span className="font-mono text-[11.5px] text-text-fainter">
                      {`npm · ${library.version}`}
                    </span>
                  </div>
                  <LibraryStatusBadge status={library.status} tooltip={null} />
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section
          id="produto"
          aria-label="Produto"
          className="grid scroll-mt-6 gap-[18px] px-5 pb-14 md:px-12 lg:grid-cols-3"
        >
          {FEATURES.map(({ icon: Icon, title, description }) => (
            <div
              key={title}
              className="flex flex-col gap-3 rounded-[12px] border border-border bg-card p-5"
            >
              <div className="flex size-[34px] items-center justify-center rounded-[9px] bg-brand-bg text-primary">
                <Icon className="size-[17px]" aria-hidden="true" />
              </div>
              <h2 className="text-[15px] font-semibold text-secondary-foreground">
                {title}
              </h2>
              <p className="text-[13.5px] leading-[1.55] text-text-faint">
                {description}
              </p>
            </div>
          ))}
        </section>
      </main>
    </div>
  );
}
