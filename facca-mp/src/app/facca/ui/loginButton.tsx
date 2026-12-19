"use client";
import { LogInIcon } from "lucide-react";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";

const LoginButton = () => (
  <Button onClick={() => signIn()}>
    <LogInIcon className="mr-2" /> Entrar
  </Button>
);

export default LoginButton;
