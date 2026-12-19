"use client";
import { useEffect, useState } from "react";
import { DownloadIcon } from "lucide-react";
import { Button } from "./ui/button";
import {
  getInstallPrompt,
  isIos,
  isStandalone,
  promptInstall,
  subscribeInstall,
  wasJustInstalled,
} from "@/lib/installPrompt";

// "Instalar app": só aparece quando o site ainda não está instalado.
// Android/Chrome: abre a instalação do sistema. iPhone: mostra o passo a passo.
const InstallAppButton = () => {
  const [, refresh] = useState(0);
  const [showIosHelp, setShowIosHelp] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    return subscribeInstall(() => refresh((n) => n + 1));
  }, []);

  if (!mounted || isStandalone() || wasJustInstalled()) return <></>;
  const canPrompt = !!getInstallPrompt();
  const ios = isIos();
  if (!canPrompt && !ios) return <></>;

  return (
    <div className="mb-2">
      <Button
        className="w-full"
        variant={"outline"}
        onClick={() => (canPrompt ? promptInstall() : setShowIosHelp((v) => !v))}
      >
        <DownloadIcon className="mr-2" /> Instalar app
      </Button>
      {showIosHelp ? (
        <p className="mt-1 rounded-md bg-secondary p-2 text-xs">
          No Safari, toque em Compartilhar (o quadrado com a seta para cima) e depois em
          &quot;Adicionar à Tela de Início&quot;.
        </p>
      ) : (
        <></>
      )}
    </div>
  );
};

export default InstallAppButton;
