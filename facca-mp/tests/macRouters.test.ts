import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { db } from "@/lib/prisma";
import { loginAs } from "./session";
import { createUser } from "./factories";
import {
  addMacDevice,
  createMacRouter,
  deleteMacRouter,
  getMacRouters,
  regenerateMacRouterToken,
} from "@/app/utils/db/macDevices";
import { GET, POST } from "@/app/api/routers/mac/route";

const URL = "http://localhost/api/routers/mac";
const post = (token: string) =>
  POST(
    new NextRequest(URL, {
      method: "POST",
      body: `token=${encodeURIComponent(token)}`,
      headers: { "content-type": "application/x-www-form-urlencoded" },
    }),
  );

describe("roteadores buscando o mac.txt", () => {
  it("só gerente cadastra; o token só aparece uma vez e não é salvo", async () => {
    const ana = await createUser({ name: "Ana" });
    loginAs(ana.id);
    expect(await createMacRouter("Corredor administrativo")).toMatchObject({ ok: false });

    const boss = await createUser({ name: "Gerente", role: "MASTER" });
    loginAs(boss.id);
    const created = await createMacRouter("Corredor administrativo");
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(await createMacRouter("Corredor administrativo")).toMatchObject({ ok: false });
    const saved = await db.macRouter.findFirstOrThrow();
    expect(saved.tokenHash).not.toContain(created.token);
    expect(saved.tokenHint).toBe(created.token.slice(-4));
  });

  it("entrega o mac.txt com o token certo e registra a busca", async () => {
    const boss = await createUser({ name: "Gerente", role: "MASTER" });
    loginAs(boss.id);
    await addMacDevice({ ownerName: "Ana", mac: "00-11-22-33-44-55" });
    const created = await createMacRouter("Corredor do APP");
    if (!created.ok) throw new Error();

    const wrong = await post("errado");
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get("x-facca-erro")).toBe("token-desconhecido");
    expect((await post("")).headers.get("x-facca-erro")).toBe("sem-token");
    expect(wrong.headers.get("www-authenticate")).toContain("Basic");
    const basic = Buffer.from(`roteador:${created.token}`).toString("base64");
    expect(
      (await GET(new NextRequest(URL, { headers: { authorization: `Basic ${basic}` } }))).status,
    ).toBe(200);
    expect((await GET(new NextRequest(`${URL}?token=${created.token}`))).status).toBe(200);
    // Sobras em volta do token (aspas, \r) não atrapalham
    expect((await post(`'${created.token}'\r`)).status).toBe(200);
    expect((await GET(new NextRequest(URL))).status).toBe(401);

    let res = await post(created.token);
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("00:11:22:33:44:55\n");
    let [router] = (await getMacRouters())!;
    expect(router.lastFetchAt).not.toBeNull();
    expect(router.upToDate).toBe(true);

    // Lista mudou: aparece como desatualizado até a próxima busca
    await addMacDevice({ ownerName: "Bia", mac: "00:11:22:33:44:66" });
    [router] = (await getMacRouters())!;
    expect(router.upToDate).toBe(false);

    res = await GET(new NextRequest(URL, { headers: { authorization: `Bearer ${created.token}` } }));
    expect((await res.text()).split("\n").filter(Boolean)).toHaveLength(2);
    [router] = (await getMacRouters())!;
    expect(router.upToDate).toBe(true);

    // Token novo derruba o antigo
    const again = await regenerateMacRouterToken(router.id);
    if (!again.ok) throw new Error();
    expect((await post(created.token)).status).toBe(401);
    expect((await post(again.token)).status).toBe(200);

    await deleteMacRouter(router.id);
    expect((await post(again.token)).status).toBe(401);
  });
});
