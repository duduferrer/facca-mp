"use client";
import { useEffect, useState } from "react";
import { Card } from "./ui/card";
import ReturnButton from "@/app/facca/ui/returnButton";
import { getMyOpenPause } from "@/app/utils/db/facca/pauses";

// Aviso com o botão "Voltei" na home, para o membro afastado da FACCA.
const PauseNotice = () => {
  const [since, setSince] = useState<string | null>(null);
  useEffect(() => {
    getMyOpenPause().then((pause) => setSince(pause?.since ?? null));
  }, []);
  if (!since) return <></>;
  return (
    <Card className="mx-2 mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
      <p className="text-sm">
        Você está afastado da FACCA desde {since.split("-").reverse().join("/")}, e a
        mensalidade não está contando. Quando voltar, aperte o botão.
      </p>
      <ReturnButton onDone={() => setSince(null)} />
    </Card>
  );
};

export default PauseNotice;
