"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BellIcon,
  ChevronRightIcon,
  HandCoinsIcon,
  Loader2Icon,
  MessageSquareTextIcon,
  ShieldCheckIcon,
} from "lucide-react";
import { getMyNotices, markMyNoticesRead, MyNotice } from "@/app/utils/db/notices";
import { NOTICES_READ_EVENT } from "@/components/noticesButton";
import { cn } from "@/lib/utils";

const iconFor = (kind: string) => {
  if (kind.startsWith("saldo")) return <HandCoinsIcon className="size-5" />;
  if (kind == "mensagem") return <MessageSquareTextIcon className="size-5" />;
  if (kind == "aprovacao") return <ShieldCheckIcon className="size-5" />;
  return <BellIcon className="size-5" />;
};

const when = (iso: string) =>
  new Intl.DateTimeFormat("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "America/Sao_Paulo",
  }).format(new Date(iso));

// Lista de avisos, do mais novo ao mais antigo. Os não lidos ficam em
// destaque nesta visita; ao abrir a página, todos passam a lidos.
const NoticesList = () => {
  const [notices, setNotices] = useState<MyNotice[] | null>();

  useEffect(() => {
    getMyNotices().then((list) => {
      setNotices(list);
      if (list?.some((n) => !n.read)) {
        markMyNoticesRead().then(() => window.dispatchEvent(new Event(NOTICES_READ_EVENT)));
      }
    });
  }, []);

  if (notices === undefined) {
    return (
      <div className="flex justify-center py-8">
        <Loader2Icon className="animate-spin text-muted-foreground" size={24} />
      </div>
    );
  }
  if (!notices?.length) {
    return (
      <p className="py-8 text-center text-sm text-muted-foreground">
        Nenhum aviso por enquanto. Quando o saldo for atualizado ou a gerência mandar uma
        mensagem, ela aparece aqui.
      </p>
    );
  }
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card">
      {notices.map((n) => (
        <li key={n.id}>
          <Link
            href={n.path}
            className={cn(
              "flex items-start gap-3 p-4 hover:bg-accent",
              !n.read && "bg-highlight/10",
            )}
          >
            <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-background text-primary dark:text-highlight">
              {iconFor(n.kind)}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className={cn("truncate", !n.read && "font-bold")}>{n.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground">{when(n.createdAt)}</span>
              </span>
              <span className="block text-sm text-muted-foreground">{n.body}</span>
            </span>
            {!n.read ? (
              <span className="mt-2 size-2 shrink-0 rounded-full bg-highlight" aria-label="Não lido" />
            ) : (
              <ChevronRightIcon className="mt-2 size-4 shrink-0 text-muted-foreground" />
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
};

export default NoticesList;
