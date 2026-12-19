"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { toast } from "@/hooks/use-toast";
import { returnFromMyPause } from "@/app/utils/db/facca/pauses";

const ReturnButton = ({ onDone }: { onDone?: () => void }) => {
  const router = useRouter();
  const [isLoading, setLoading] = useState(false);
  const handleClick = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await returnFromMyPause();
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title: "Bem-vindo de volta!", description: "A mensalidade volta a contar hoje." });
    onDone?.();
    router.refresh();
  };
  return (
    <Button onClick={handleClick} disabled={isLoading}>
      Voltei
    </Button>
  );
};

export default ReturnButton;
