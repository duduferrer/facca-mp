import { notFound } from "next/navigation";
import { isDevLoginEnabled } from "@/lib/devLogin";
import DevLoginForm from "./devLoginForm";
export const dynamic = "force-dynamic";

// Página do login de teste. Em produção ela não existe (404).
const DevLoginPage = () => {
  if (!isDevLoginEnabled()) notFound();
  return (
    <div className="mt-24 mx-4 sm:mx-auto sm:max-w-sm">
      <h1 className="font-bold text-lg text-center mb-1">LOGIN DE TESTE</h1>
      <p className="text-sm text-center text-muted-foreground mb-4">
        Só existe fora da produção.
      </p>
      <DevLoginForm />
    </div>
  );
};

export default DevLoginPage;
