"use client";
import { useEffect, useState } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ConfirmButton from "@/components/confirmButton";
import { toast } from "@/hooks/use-toast";
import { isRandomMac, normalizeMac } from "@/lib/mac";
import {
  getMyMacDevices,
  MacDeviceItem,
  removeMyMacDevice,
  requestMyMacDevice,
} from "@/app/utils/db/macDevices";

const statusText = {
  PENDING: "Aguardando aprovação",
  APPROVED: "Liberado",
  REJECTED: "Recusado",
};

// A pessoa cadastra os próprios aparelhos; o gerente aprova antes de liberar.
const MyDevices = () => {
  const [devices, setDevices] = useState<MacDeviceItem[] | null>();
  const [mac, setMac] = useState("");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);

  const load = () => getMyMacDevices().then(setDevices);
  useEffect(() => {
    load();
  }, []);

  const normalized = normalizeMac(mac);

  const handleAdd = async () => {
    if (busy) return;
    setBusy(true);
    const result = await requestMyMacDevice(mac, label);
    setBusy(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title: "Enviado para aprovação" });
    setMac("");
    setLabel("");
    load();
  };

  const handleRemove = async (id: string) => {
    const result = await removeMyMacDevice(id);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    load();
  };

  if (devices === undefined) return <p className="text-sm">Carregando…</p>;
  if (devices === null) return <Card className="p-4 text-sm">Entre com a sua conta.</Card>;

  return (
    <>
      <Card className="space-y-2 p-4">
        <h2 className="font-semibold">Cadastrar aparelho</h2>
        <Input placeholder="AA:BB:CC:DD:EE:FF" value={mac} onChange={(e) => setMac(e.target.value)} />
        {mac && !normalized ? (
          <p className="text-xs text-red-600">MAC inválido. São 6 pares de 0-9 e A-F.</p>
        ) : normalized && isRandomMac(normalized) ? (
          <p className="text-xs text-amber-600">
            Esse parece um endereço privado. Desligue o &quot;Endereço privado&quot; do celular para
            a rede da FACCA, senão ele pode mudar.
          </p>
        ) : (
          <></>
        )}
        <Input
          placeholder="Aparelho, ex.: celular, notebook"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
        />
        <Button disabled={busy || !normalized} onClick={handleAdd}>
          Enviar para aprovação
        </Button>
        <details className="text-sm text-muted-foreground">
          <summary>Onde acho o MAC?</summary>
          <ul className="mt-1 list-disc pl-5">
            <li>iPhone: Ajustes › Wi-Fi › (i) da rede › Endereço Wi-Fi (desligue o endereço privado).</li>
            <li>Android: Wi-Fi › engrenagem da rede › Privacidade: usar MAC do dispositivo; o MAC aparece em Avançado.</li>
            <li>Windows: Prompt de comando › ipconfig /all › Endereço Físico do Wi-Fi.</li>
            <li>Mac: Ajustes do Sistema › Wi-Fi › Detalhes › Endereço Wi-Fi.</li>
          </ul>
        </details>
      </Card>
      <Card className="p-4">
        <h2 className="mb-2 font-semibold">Meus aparelhos</h2>
        {devices.length ? (
          <ul className="divide-y text-sm">
            {devices.map((d) => (
              <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-mono">{d.mac.toUpperCase()}</span>
                  {d.label ? ` · ${d.label}` : ""}
                  <span className="block text-xs text-muted-foreground">{statusText[d.status]}</span>
                </span>
                <ConfirmButton
                  title="Remover este aparelho?"
                  description="Ele deixa de ter acesso ao Wi-Fi na próxima atualização dos roteadores."
                  confirmLabel="Remover"
                  onConfirm={() => handleRemove(d.id)}
                >
                  <Trash2Icon className="size-4" />
                </ConfirmButton>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">Nenhum aparelho cadastrado.</p>
        )}
      </Card>
    </>
  );
};

export default MyDevices;
