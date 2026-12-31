"use client";

import { useState } from "react";
import { getInitials } from "@/lib/initials";
import { cn } from "@/lib/utils";

export type UserAvatarProps = {
  name?: string | null;
  email: string;
  avatarUrl?: string | null;
  // vazio (padrão) = decorativa: use quando o nome já está escrito ao lado
  alt?: string;
  // tamanho do círculo e tamanho/peso das iniciais
  className?: string;
};

// Foto do usuário, ou as iniciais quando não há foto ou ela não carrega
// (ex: arquivo apagado do disco).
export function UserAvatar({
  name,
  email,
  avatarUrl,
  alt = "",
  className,
}: UserAvatarProps) {
  // guarda a URL que falhou, não um booleano: uma foto nova é tentada de novo
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (avatarUrl && avatarUrl !== failedUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={`${process.env.NEXT_PUBLIC_API_URL}${avatarUrl}`}
        alt={alt}
        className={cn(
          "shrink-0 rounded-full border border-checkbox-border object-cover",
          className,
        )}
        onError={() => setFailedUrl(avatarUrl)}
      />
    );
  }

  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full border border-checkbox-border bg-track font-semibold text-text-dim",
        className,
      )}
    >
      <span>{getInitials(name, email)}</span>
    </div>
  );
}
