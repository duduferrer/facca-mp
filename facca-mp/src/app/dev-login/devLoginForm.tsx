"use client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { signIn } from "next-auth/react";
import { useState } from "react";

const DevLoginForm = () => {
  const [password, setPassword] = useState("");
  const [isLoading, setLoading] = useState(false);

  const login = async (role: "usuario" | "gerente") => {
    if (isLoading) return;
    setLoading(true);
    const result = await signIn("dev-login", {
      role,
      password,
      redirect: false,
    });
    setLoading(false);
    if (result?.ok) {
      window.location.href = "/mp";
    } else {
      toast({ variant: "destructive", title: "Senha errada ou login de teste desligado." });
    }
  };

  return (
    <div className="space-y-3">
      <div className="space-y-1">
        <Label htmlFor="dev-password">Senha de teste</Label>
        <Input
          id="dev-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
      </div>
      <Button className="w-full" disabled={isLoading} onClick={() => login("usuario")}>
        Entrar como usuário
      </Button>
      <Button
        className="w-full"
        variant={"outline"}
        disabled={isLoading}
        onClick={() => login("gerente")}
      >
        Entrar como gerente
      </Button>
    </div>
  );
};

export default DevLoginForm;
