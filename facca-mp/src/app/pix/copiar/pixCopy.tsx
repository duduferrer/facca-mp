"use client";
import { useEffect, useState } from "react";
import { CheckIcon, CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

// Copia o Pix ao abrir. Se o celular bloquear a cópia automática, o botão
// grande "Copiar" faz a cópia com um toque.
const PixCopy = ({ pix, title }: { pix: string; title: string }) => {
  const [state, setState] = useState<"trying" | "copied" | "blocked">("trying");

  const copy = () =>
    navigator.clipboard
      .writeText(pix)
      .then(() => setState("copied"))
      .catch(() => setState("blocked"));

  useEffect(() => {
    copy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pix]);

  return (
    <Card className="space-y-4 p-4 text-center">
      <h1 className="text-xl">{title}</h1>
      <p className="text-sm text-muted-foreground">
        {state == "copied"
          ? "Pix copiado. Cole no app do seu banco."
          : "Toque em Copiar e cole no app do seu banco."}
      </p>
      <Button onClick={copy} className="h-16 w-full text-lg">
        {state == "copied" ? (
          <>
            <CheckIcon className="mr-2 size-6" /> Copiado
          </>
        ) : (
          <>
            <CopyIcon className="mr-2 size-6" /> Copiar
          </>
        )}
      </Button>
      <p className="break-all rounded-md bg-secondary p-2 font-mono text-xs">{pix}</p>
    </Card>
  );
};

export default PixCopy;
