"use client";
import { useState } from "react";
import { UserIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { initialsOf } from "@/hooks/use-app-shell";

// Avatar redondo com a foto do Google. Sem foto (ou se ela não carregar),
// mostra as iniciais do nome; sem nome, o ícone de pessoa.
const UserAvatar = ({
  name,
  image,
  className,
}: {
  name?: string | null;
  image?: string | null;
  className?: string;
}) => {
  const [failed, setFailed] = useState(false);
  const initials = initialsOf(name);
  return (
    <span
      className={cn(
        "grid size-10 shrink-0 place-items-center overflow-hidden rounded-full border-2 border-border bg-background font-display text-base font-semibold text-foreground",
        className,
      )}
      aria-hidden="true"
    >
      {image && !failed ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={image}
          alt=""
          referrerPolicy="no-referrer"
          className="size-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        initials || <UserIcon className="size-5" />
      )}
    </span>
  );
};

export default UserAvatar;
