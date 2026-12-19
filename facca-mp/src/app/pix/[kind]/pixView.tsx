"use client";
import { useEffect, useState } from "react";
import { CopyIcon } from "lucide-react";
import QRCode from "qrcode";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { BRL } from "@/app/utils/convertAsCurrency";
import { getMyPix } from "@/app/utils/db/notifications";

// Página aberta pela notificação: mostra e copia o Pix de quem está logado.
const PixView = ({ kind }: { kind: "MP" | "FACCA" }) => {
  const [data, setData] = useState<{ pix: string | null; debt: number } | null>();
  const [qr, setQr] = useState("");

  const copy = (pix: string, quiet = false) =>
    navigator.clipboard.writeText(pix).then(
      () => toast({ title: "Pix copiado!" }),
      () => {
        if (!quiet) toast({ variant: "destructive", title: "Não foi possível copiar." });
      },
    );

  useEffect(() => {
    getMyPix(kind).then((result) => {
      setData(result);
      if (result?.pix) {
        QRCode.toDataURL(result.pix).then(setQr);
        copy(result.pix, true); // tenta copiar direto (alguns navegadores não deixam)
      }
    });
  }, [kind]);

  if (data === undefined) return <p className="text-sm">Carregando…</p>;
  if (data === null) return <Card className="p-4 text-sm">Entre com a sua conta.</Card>;
  if (!data.debt) return <Card className="p-4 text-sm">Você não tem valores pendentes.</Card>;
  if (!data.pix)
    return (
      <Card className="p-4 text-sm">
        Você deve {BRL.format(data.debt)}, mas o Pix não está configurado. Fale com a gerência.
      </Card>
    );
  return (
    <Card className="space-y-3 p-4 text-center">
      <p>Valor: {BRL.format(data.debt)}</p>
      {qr ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={qr} alt="QR code do Pix" className="mx-auto size-56" />
      ) : (
        <></>
      )}
      <p className="break-all rounded-md bg-secondary p-2 font-mono text-xs">{data.pix}</p>
      <Button onClick={() => copy(data.pix!)} className="w-full">
        <CopyIcon className="mr-2 size-4" /> Copiar Pix
      </Button>
    </Card>
  );
};

export default PixView;
