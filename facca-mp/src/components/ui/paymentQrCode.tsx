import { Card } from "./card";
import { Button } from "./button";
import { CopyIcon } from "lucide-react";
import { ReactNode, useEffect, useState } from "react";
import QRCode from "qrcode";
import Image from "next/image";
import { toast } from "@/hooks/use-toast";

// Mostra um Pix (QR code + copia e cola). Sem pix, mostra a mensagem.
// children aparece dentro do card, embaixo (ex.: "Pagar para alguém").
const PaymentQrCode = ({
  pix,
  title,
  emptyMessage,
  children,
}: {
  pix: string | null;
  title: string;
  emptyMessage: string;
  children?: ReactNode;
}) => {
  const [qrCode, setQrCode] = useState("");
  const handleCopyClick = () => {
    if (!pix) return;
    navigator.clipboard.writeText(pix).then(() => {
      toast({
        variant: "default",
        title: "Copiado!",
        description: "Pix copia e cola copiado com sucesso!",
      });
    });
  };
  useEffect(() => {
    if (!pix) return;
    QRCode.toDataURL(pix).then((url) => {
      setQrCode(url);
    });
  }, [pix]);

  if (!pix) {
    return (
      <Card className="overflow-clip text-center py-3 -mt-2 mb-2">
        <p className="text-secondary-foreground text-sm">{emptyMessage}</p>
        {children ? <div className="mt-2 px-3 text-left">{children}</div> : <></>}
      </Card>
    );
  }
  return (
    <Card className="overflow-clip text-center py-3 -mt-2 mb-2">
      <p className="text-secondary-foreground text-sm">{title}</p>
      {qrCode ? (
        <Image
          src={qrCode}
          alt="qrcode"
          width={200}
          height={200}
          className="pb-3 mx-auto"
        />
      ) : (
        <></>
      )}
      <Button variant="outline" onClick={handleCopyClick}>
        <CopyIcon />
        Copiar
      </Button>
      {children ? <div className="mt-2 px-3 text-left">{children}</div> : <></>}
    </Card>
  );
};

export default PaymentQrCode;
