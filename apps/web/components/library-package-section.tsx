"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { Link2, RefreshCw } from "lucide-react";
import { z } from "zod";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatRelativeTime } from "@/lib/relative-time";
import {
  linkLibraryPackage,
  LinkLibraryPackageError,
  refreshLibraryPackage,
  RefreshLibraryPackageError,
  type LibraryDetail,
  type LibraryPackage,
  type PackageEcosystem,
} from "../lib/api/libraries";

type LibraryPackageSectionProps = {
  library: LibraryDetail;
};

const REGISTRY_LABELS: Record<PackageEcosystem, string> = {
  npm: "npm",
  pypi: "PyPI",
};
const ECOSYSTEMS = ["npm", "pypi"] as const satisfies PackageEcosystem[];

// Bloco "Pacote npm"/"Pacote PyPI" do drawer "Detalhe da biblioteca" (Sprint
// 6). Os metadados vêm guardados no banco — o registry só é consultado ao
// vincular e no "Verificar agora". A resposta das duas ações já é o detalhe
// atualizado, gravado direto no cache do drawer.
export function LibraryPackageSection({ library }: LibraryPackageSectionProps) {
  return (
    <div className="flex flex-col gap-[7px]">
      <h3 className="text-[12.5px] font-medium text-secondary-foreground">
        {library.package
          ? `Pacote ${REGISTRY_LABELS[library.package.ecosystem]}`
          : "Pacote"}
      </h3>
      {library.package ? (
        <LinkedPackage libraryId={library.id} pkg={library.package} />
      ) : (
        <LinkPackageForm libraryId={library.id} suggestion={library.name} />
      )}
    </div>
  );
}

function useSaveLibraryDetail(libraryId: string) {
  const queryClient = useQueryClient();

  return (detail: LibraryDetail) => {
    queryClient.setQueryData(["library", libraryId], detail);
    // a versão mais recente/depreciada alimenta o status do catálogo
    queryClient.invalidateQueries({ queryKey: ["libraries-catalog"] });
  };
}

function LinkedPackage({
  libraryId,
  pkg,
}: {
  libraryId: string;
  pkg: LibraryPackage;
}) {
  const save = useSaveLibraryDetail(libraryId);
  const refresh = useMutation({
    mutationFn: () => refreshLibraryPackage(libraryId),
    onSuccess: save,
  });

  const hasMeta = pkg.license || pkg.homepageUrl || pkg.repositoryUrl;

  return (
    <div className="overflow-hidden rounded-[8px] border border-border bg-surface-input">
      <div className="flex flex-col gap-[9px] px-[13px] py-[11px]">
        <div className="flex items-center justify-between gap-3">
          <span
            data-testid="package-name"
            className="truncate font-mono text-[13px] text-foreground"
          >
            {pkg.name}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            <span className="text-[11.5px] text-text-faint">mais recente</span>
            <span
              className={
                pkg.latestVersion
                  ? "font-mono text-[13px] text-foreground"
                  : "font-mono text-[13px] text-text-fainter"
              }
            >
              {pkg.latestVersion ?? "—"}
            </span>
          </span>
        </div>

        {pkg.deprecated && (
          <div className="flex flex-col gap-1.5 rounded-[7px] bg-danger-bg px-[11px] py-[9px]">
            <Badge variant="danger" className="px-0 py-0">
              Depreciada
            </Badge>
            <p className="text-[12px] leading-[1.5] break-words text-destructive">
              {pkg.deprecated}
            </p>
          </div>
        )}

        {hasMeta && (
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1">
            {pkg.license && (
              <span className="flex items-center gap-[5px] text-[12px]">
                <span className="text-text-faint">licença</span>
                <span className="text-muted-foreground">{pkg.license}</span>
              </span>
            )}
            {pkg.homepageUrl && (
              <a
                href={pkg.homepageUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[12.5px] text-primary hover:underline"
              >
                ↗ documentação
              </a>
            )}
            {pkg.repositoryUrl && (
              <a
                href={pkg.repositoryUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[12.5px] text-primary hover:underline"
              >
                ↗ repositório
              </a>
            )}
          </div>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-border-faint py-1.5 pr-2 pl-[13px]">
        <span className="text-[12px] text-text-faint">
          {pkg.checkedAt
            ? `verificado ${formatRelativeTime(pkg.checkedAt)}`
            : "ainda não verificado"}
        </span>
        <Button
          type="button"
          variant="outline"
          size="xs"
          disabled={refresh.isPending}
          onClick={() => refresh.mutate()}
          className="h-auto px-2.5 py-[5px] text-[12px]"
        >
          <RefreshCw className="size-[13px]" />
          {refresh.isPending ? "verificando..." : "Verificar agora"}
        </Button>
      </div>

      {refresh.isError && (
        <p className="px-[13px] pb-2.5 text-xs text-destructive">
          {refresh.error instanceof RefreshLibraryPackageError
            ? refresh.error.message
            : "Não foi possível verificar o pacote. Tente novamente."}
        </p>
      )}
    </div>
  );
}

const linkFormSchema = z.object({
  ecosystem: z.enum(ECOSYSTEMS),
  packageName: z.string().trim().min(1, "Informe o nome do pacote"),
});

type LinkFormValues = z.infer<typeof linkFormSchema>;

function LinkPackageForm({
  libraryId,
  suggestion,
}: {
  libraryId: string;
  suggestion: string;
}) {
  const save = useSaveLibraryDetail(libraryId);
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<LinkFormValues>({
    resolver: zodResolver(linkFormSchema),
    // o nome do catálogo é livre ("tailwind css"): é só uma sugestão
    defaultValues: { ecosystem: "npm", packageName: suggestion },
  });

  const link = useMutation({
    mutationFn: ({ ecosystem, packageName }: LinkFormValues) =>
      linkLibraryPackage(libraryId, packageName, ecosystem),
    onSuccess: save,
  });
  const registryLabel = REGISTRY_LABELS[watch("ecosystem")];

  return (
    <form
      noValidate
      onSubmit={handleSubmit((data) => link.mutate(data))}
      className="flex flex-col gap-2.5 rounded-[8px] border border-border bg-surface-input px-[13px] py-[11px]"
    >
      <p className="text-[12px] leading-[1.5] text-text-faint">
        Não vinculada a um pacote — sem vínculo, sem versão mais recente nem
        status.
      </p>
      <div
        role="radiogroup"
        aria-label="Registry do pacote"
        className="flex items-center gap-4"
      >
        {ECOSYSTEMS.map((ecosystem) => (
          <label
            key={ecosystem}
            className="flex cursor-pointer items-center gap-2 text-[12.5px] text-secondary-foreground"
          >
            <input
              type="radio"
              value={ecosystem}
              disabled={link.isPending}
              className="size-[13px] accent-primary"
              // o erro da tentativa anterior era do outro registry
              {...register("ecosystem", { onChange: () => link.reset() })}
            />
            {REGISTRY_LABELS[ecosystem]}
          </label>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <Input
          type="text"
          aria-label={`Nome do pacote no ${registryLabel}`}
          aria-invalid={errors.packageName ? true : undefined}
          className="flex-1 font-mono"
          {...register("packageName")}
        />
        <Button type="submit" disabled={link.isPending}>
          <Link2 />
          {link.isPending ? "vinculando..." : `Vincular ao ${registryLabel}`}
        </Button>
      </div>

      {errors.packageName && (
        <p className="text-xs text-destructive">{errors.packageName.message}</p>
      )}

      {link.isError && (
        <p className="text-xs text-destructive">
          {link.error instanceof LinkLibraryPackageError
            ? link.error.message
            : "Não foi possível vincular o pacote. Tente novamente."}
        </p>
      )}
    </form>
  );
}
