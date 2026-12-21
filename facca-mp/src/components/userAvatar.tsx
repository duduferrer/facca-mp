"use client";
import { UserIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { initialsOf } from "@/hooks/use-app-shell";

// Avatar redondo com as iniciais do nome (sem nome: ícone de pessoa).
const UserAvatar = ({
  name,
  className,
}: {
  name?: string | null;
  className?: string;
}) => {
  const initials = initialsOf(name);
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center rounded-full border-2 border-border bg-background font-display text-base font-semibold text-foreground",
        className,
      )}
      aria-hidden="true"
    >
      {initials || <UserIcon className="size-5" />}
    </span>
  );
};

export default UserAvatar;
