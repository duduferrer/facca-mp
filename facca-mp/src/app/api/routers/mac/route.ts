// mac.txt para os roteadores OpenWrt. Cada roteador manda o próprio token no
// endereço (?token=...), no corpo "token=..." de um POST, ou no cabeçalho
// Authorization (Bearer, ou Basic com o token como senha).
// Como a Starlink não aceita conexão de fora, é o roteador que busca.
import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/prisma";
import { approvedMacTxt, sha256 } from "@/lib/macTxt";
import { audit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const readToken = async (req: NextRequest) => {
  // No endereço (?token=...): o único jeito que o wget antigo do OpenWrt
  // (uclient-fetch) consegue mandar. Ele não tem --header, manda o corpo do
  // POST em pedaços (chunked), que não chegava aqui, e o Basic também falhou.
  const fromQuery = req.nextUrl.searchParams.get("token");
  if (fromQuery?.trim()) return fromQuery.trim();
  const auth = req.headers.get("authorization") ?? "";
  if (auth.toLowerCase().startsWith("bearer ")) return auth.slice(7).trim();
  // Basic: o wget do OpenWrt manda com --user=roteador --password=TOKEN depois
  // do primeiro 401 (que traz WWW-Authenticate). Não depende do corpo do POST.
  if (auth.toLowerCase().startsWith("basic ")) {
    const decoded = Buffer.from(auth.slice(6).trim(), "base64").toString("utf8");
    const sep = decoded.indexOf(":");
    const password = sep >= 0 ? decoded.slice(sep + 1) : "";
    const user = sep >= 0 ? decoded.slice(0, sep) : decoded;
    if (password.trim() || user.trim()) return (password.trim() || user).trim();
  }
  if (req.method == "POST") {
    const body = (await req.text()).slice(0, 500);
    const fromForm = new URLSearchParams(body).get("token");
    if (fromForm) return fromForm.trim();
  }
  return "";
};

// O token do site tem 32 letras de base64url. Se veio com sobra (aspas, \r,
// "TOKEN" na frente), tenta também o pedaço que tem esse formato.
const candidates = (token: string) => {
  const found = token.match(/[A-Za-z0-9_-]{32}/g) ?? [];
  return [...new Set([token, ...found])];
};

// 401 com o motivo no corpo, no cabeçalho X-Facca-Erro e no log da Vercel.
// O WWW-Authenticate faz o wget do OpenWrt repetir o GET com a senha.
const refuse = async (
  req: NextRequest,
  reason: "sem-token" | "token-desconhecido",
  token: string,
) => {
  await audit({
    action: "roteador.baixar-lista",
    actor: null,
    target: { type: "roteador" },
    error: reason,
    userAgent: req.headers.get("user-agent"),
  });
  console.warn("[routers/mac] 401", {
    reason,
    method: req.method,
    auth: (req.headers.get("authorization") ?? "").split(" ")[0] || null,
    contentType: req.headers.get("content-type"),
    contentLength: req.headers.get("content-length"),
    chunked: req.headers.get("transfer-encoding"),
    tokenLength: token.length,
    tokenEnd: token.slice(-4),
  });
  const text =
    reason == "sem-token"
      ? "nenhum token recebido: mande token=... no corpo do POST\n"
      : "token não confere com nenhum roteador: gere um novo em facca.app.br, Gerência > Endereços MAC\n";
  return new NextResponse(text, {
    status: 401,
    headers: { "X-Facca-Erro": reason, "WWW-Authenticate": 'Basic realm="facca-mac"' },
  });
};

const handle = async (req: NextRequest) => {
  const token = await readToken(req);
  if (!token) return refuse(req, "sem-token", token);
  const router = await db.macRouter.findFirst({
    where: { tokenHash: { in: candidates(token).map(sha256) } },
  });
  if (!router) return refuse(req, "token-desconhecido", token);

  const txt = await approvedMacTxt();
  const hash = sha256(txt);
  // Só registra quando a lista mudou (o roteador busca a cada 5 minutos)
  if (router.lastHash != hash) {
    await audit({
      action: "roteador.baixar-lista",
      actor: null,
      target: { type: "roteador", id: router.id, name: router.name },
      details: { macs: txt ? txt.trim().split("\n").length : 0 },
      userAgent: req.headers.get("user-agent"),
    });
  }
  await db.macRouter.update({
    where: { id: router.id },
    data: { lastFetchAt: new Date(), lastHash: hash },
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
