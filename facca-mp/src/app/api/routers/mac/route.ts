// mac.txt para os roteadores OpenWrt. Cada roteador manda o próprio token
// (no corpo "token=..." de um POST, ou no cabeçalho Authorization: Bearer).
// Como a Starlink não aceita conexão de fora, é o roteador que busca.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { approvedMacTxt, sha256 } from "@/lib/macTxt";

export const dynamic = "force-dynamic";

const readToken = async (req: NextRequest) => {
  const auth = req.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  if (req.method == "POST") {
    const body = (await req.text()).slice(0, 500);
    const fromForm = new URLSearchParams(body).get("token");
    if (fromForm) return fromForm.trim();
  }
  return "";
};

const handle = async (req: NextRequest) => {
  const token = await readToken(req);
  const router = token ? await db.macRouter.findUnique({ where: { tokenHash: sha256(token) } }) : null;
  if (!router) return new NextResponse("token inválido\n", { status: 401 });

  const txt = await approvedMacTxt();
  await db.macRouter.update({
    where: { id: router.id },
    data: { lastFetchAt: new Date(), lastHash: sha256(txt) },
  });
  return new NextResponse(txt, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Mac-Count": String(txt ? txt.trim().split("\n").length : 0),
    },
  });
};

export const GET = handle;
export const POST = handle;
