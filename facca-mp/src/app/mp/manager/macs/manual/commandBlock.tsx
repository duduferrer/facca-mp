"use client";
import { CopyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";

// Bloco de comandos para colar no SSH do roteador, com botão de copiar.
const CommandBlock = ({ children }: { children: string }) => (
  <div className="relative">
    <pre className="overflow-x-auto rounded-md bg-secondary p-3 pr-12 font-mono text-xs leading-relaxed">
      {children}
    </pre>
    <Button
      size="icon"
      variant="ghost"
      className="absolute right-1 top-1 size-8"
      aria-label="Copiar comandos"
      onClick={() =>
        navigator.clipboard.writeText(children).then(() => toast({ title: "Copiado" }))
      }
    >
      <CopyIcon className="size-4" />
    </Button>
  </div>
);

export default CommandBlock;
