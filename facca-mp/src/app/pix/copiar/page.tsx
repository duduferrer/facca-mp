import Link from "next/link";
import type { Metadata } from "next";
import { Card } from "@/components/ui/card";
import { BRL } from "@/app/utils/convertAsCurrency";
import { generatePixFacca, generatePixMP } from "@/app/utils/pixGenerator";
import { readPixLink } from "@/lib/pixLink";
import PixCopy from "./pixCopy";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Copiar Pix",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

const makePix = (kind: "MP" | "FACCA", amount: number, userId: string) => {
  try {
    return kind == "FACCA"
      ? generatePixFacca(amount.toFixed(2))
      : generatePixMP(amount.toFixed(2), userId);
  } catch {
    return null;
  }
};

// Página mínima aberta pelo "Copiar Pix" da notificação: só o código do Pix
// daquele aviso, que ela tenta copiar sozinha ao abrir.
const PixCopyPage = async ({ searchParams }: { searchParams: Promise<{ t?: string }> }) => {
  const { t } = await searchParams;
  const link = readPixLink(t);

  if (!link || link == "expired") {
    return (
      <div className="mx-auto max-w-md px-4 pt-6">
        <Card className="space-y-2 p-4 text-sm">
          <p>
            {link == "expired" ? "Este link do Pix expirou." : "Este link do Pix não é válido."}
          </p>
          <p>
            Veja o valor atualizado em{" "}
            <Link href="/mp" className="underline">
              facca.app.br
            </Link>
            .
          </p>
        </Card>
      </div>
    );
  }

  const pix = makePix(link.kind, link.amount, link.userId);
  const area = link.kind == "FACCA" ? "FACCA" : "Marketplace";
  return (
    <div className="mx-auto max-w-md px-4 pt-6">
      {pix ? (
        <PixCopy pix={pix} title={`Pix ${area}: ${BRL.format(link.amount)}`} />
      ) : (
        <Card className="p-4 text-sm">O Pix não está configurado. Fale com a gerência.</Card>
      )}
    </div>
  );
};

export default PixCopyPage;
