"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { BookOpenIcon, CopyIcon, RouterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ConfirmButton from "@/components/confirmButton";
import { toast } from "@/hooks/use-toast";
import {
  createMacRouter,
  deleteMacRouter,
  getMacRouters,
  MacRouterItem,
  regenerateMacRouterToken,
} from "@/app/utils/db/macDevices";

const when = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })
    : "nunca";

// Roteadores que buscam o mac.txt. O token aparece uma vez só, para colar no roteador.
const RoutersCard = ({ refreshKey }: { refreshKey: number }) => {
  const [routers, setRouters] = useState<MacRouterItem[]>();
  const [name, setName] = useState("");
  const [shown, setShown] = useState<{ name: string; token: string } | null>(null);

  const load = () => getMacRouters().then(setRouters);
  useEffect(() => {
    load();
  }, [refreshKey]);

  const showToken = (routerName: string, result: { ok: boolean; token?: string; error?: string }) => {
    if (!result.ok || !result.token) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    setShown({ name: routerName, token: result.token });
    load();
  };

  const copy = (text: string) =>
    navigator.clipboard.writeText(text).then(() => toast({ title: "Copiado" }));

  if (!routers) return <></>;
  const setupCommand = shown
    ? `echo '${shown.token}' > /root/.facca_token && chmod 600 /root/.facca_token`
    : "";

  return (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <RouterIcon className="size-5" /> Roteadores
      </h2>
      <p className="text-sm text-muted-foreground">
        Cada roteador busca o mac.txt aqui a cada 5 minutos e só atualiza a whitelist quando a
        lista muda.
      </p>
      <Button asChild size="sm" variant="outline">
        <Link href="/mp/manager/macs/manual">
          <BookOpenIcon className="mr-2 size-4" /> Manual do roteador: do OpenWrt ao cron
        </Link>
      </Button>
      {routers.length ? (
        <ul className="divide-y text-sm">
          {routers.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <strong>{r.name}</strong> · token …{r.tokenHint}
                <span className="block text-xs text-muted-foreground">
                  Última busca: {when(r.lastFetchAt)} ·{" "}
                  {r.lastFetchAt
                    ? r.upToDate
                      ? "com a lista atual"
                      : "pega a lista nova na próxima busca"
                    : "ainda não buscou"}
                </span>
              </span>
              <span className="flex gap-2">
                <ConfirmButton
                  title={`Novo token para ${r.name}?`}
                  description="O token atual para de funcionar na hora. Você vai precisar colocar o novo no roteador."
                  confirmLabel="Gerar"
                  onConfirm={async () => showToken(r.name, await regenerateMacRouterToken(r.id))}
                >
                  Novo token
                </ConfirmButton>
                <ConfirmButton
                  title={`Excluir ${r.name}?`}
                  description="O roteador deixa de conseguir buscar o mac.txt."
                  onConfirm={async () => {
                    await deleteMacRouter(r.id);
                    load();
                  }}
                >
                  Excluir
                </ConfirmButton>
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted-foreground">Nenhum roteador cadastrado.</p>
      )}
      <div className="flex gap-2">
        <Input
          placeholder="Ex.: Corredor administrativo"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Button
          onClick={async () => {
            const result = await createMacRouter(name);
            if (result.ok) setName("");
            showToken(name.trim(), result);
          }}
        >
          Adicionar
        </Button>
      </div>
      {shown ? (
        <div className="space-y-2 rounded-md border border-amber-500 p-3 text-sm">
          <p>
            Token de <strong>{shown.name}</strong>. Ele só aparece agora: rode o comando abaixo no
            roteador (SSH) para salvá-lo em /root/.facca_token.
          </p>
          <p className="break-all rounded bg-secondary p-2 font-mono text-xs">{setupCommand}</p>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => copy(setupCommand)}>
              <CopyIcon className="mr-2 size-4" /> Copiar comando
            </Button>
            <Button size="sm" variant="outline" onClick={() => setShown(null)}>
              Já salvei
            </Button>
          </div>
        </div>
      ) : (
        <></>
      )}
    </Card>
  );
};

export default RoutersCard;
