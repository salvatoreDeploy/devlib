import { ChevronDown } from "lucide-react";
import { UserAvatar } from "@/components/user-avatar";

export type ProfileButtonProps = {
  name?: string | null;
  email: string;
  avatarUrl?: string | null;
};

export function ProfileButton({ name, email, avatarUrl }: ProfileButtonProps) {
  return (
    <div className="flex items-center gap-2.5">
      <div className="flex flex-col items-end gap-0.5">
        {name && (
          <span className="text-[13px] font-semibold text-foreground">
            {name}
          </span>
        )}
        <span className="text-[12px] text-text-faint">{email}</span>
      </div>
      <UserAvatar
        name={name}
        email={email}
        avatarUrl={avatarUrl}
        className="size-[34px] text-[12px] text-foreground"
      />
      <ChevronDown className="size-[14px] text-text-faint" aria-hidden="true" />
    </div>
  );
}
