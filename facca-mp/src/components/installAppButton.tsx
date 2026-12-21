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
const InstallAppButton = ({ asRow = false }: { asRow?: boolean }) => {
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
    <div className={asRow ? "" : "mb-2"}>
      {asRow ? (
        // linha de lista, como as outras do perfil e do "Mais"
        <button
          type="button"
          className="flex h-12 w-full items-center gap-4 rounded-lg px-2 text-left text-base hover:bg-accent hover:text-accent-foreground"
          onClick={() => (canPrompt ? promptInstall() : setShowIosHelp((v) => !v))}
        >
          <DownloadIcon className="size-5 shrink-0" /> Instalar app
        </button>
      ) : (
        <Button
          className="w-full"
          variant={"outline"}
          onClick={() => (canPrompt ? promptInstall() : setShowIosHelp((v) => !v))}
        >
          <DownloadIcon className="mr-2" /> Instalar app
        </Button>
      )}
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
