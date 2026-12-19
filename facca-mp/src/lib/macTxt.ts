// Monta o mac.txt dos dispositivos aprovados (usado pelo gerente e pela rota
// dos roteadores). Só do servidor.
import { createHash, randomBytes } from "crypto";
import { db } from "@/lib/prisma";
import { buildMacTxt } from "@/lib/mac";

export const approvedMacTxt = async () => {
  const devices = await db.macDevice.findMany({
    where: { status: "APPROVED" },
    orderBy: [{ ownerName: "asc" }, { createdAt: "asc" }],
    select: { mac: true },
  });
  return buildMacTxt(devices.map((d) => d.mac));
};

export const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

/** Token novo para um roteador: só o hash fica salvo. */
export const newRouterToken = () => {
  const token = randomBytes(24).toString("base64url");
  return { token, tokenHash: sha256(token), tokenHint: token.slice(-4) };
};
