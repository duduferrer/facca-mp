// Aviso de saldo depois de um lançamento do gerente (Saldo do MP, extra ou
// pagamento à mão da FACCA): a pessoa recebe o push "FACCA/Marketplace
// atualizada" com o saldo novo (se não desligou "Saldo alterado pela
// gerência" no perfil) e o mesmo aviso fica na
// xícara. Só do servidor; nunca derruba o lançamento (um erro só vai para o log).
import { db } from "@/lib/prisma";
import { isBetaOpen } from "@/lib/beta";
import { MANAGER_ROLE, roleHierarchy } from "@/lib/roles";
import { pushConfigured, sendPushes, type PushPayload, type PushTarget } from "@/lib/notify";
import { recordNotices, type NewNotice } from "@/lib/notices";
import { signPixLink } from "@/lib/pixLink";
import { BRL } from "@/app/utils/convertAsCurrency";
import { allFaccaBalances } from "@/app/utils/db/facca/balances";

const siteUrl = () => (process.env.NEXTAUTH_URL ?? "https://facca.app.br").replace(/\/$/, "");

/**
 * Avisa as pessoas cujo saldo mudou. Para o MP, `ids` são usuários; para a
 * FACCA, membros (quem não está ligado a uma conta fica sem aviso).
 * Devolve quantos pushes saíram.
 */
export const notifyBalanceChange = async (kind: "MP" | "FACCA", ids: string[]) => {
  try {
    const unique = [...new Set(ids.map(String))];
    if (!unique.length) return 0;

    let people: { userId: string; balance: number }[];
    if (kind == "FACCA") {
      const wanted = new Set(unique);
      people = (await allFaccaBalances())
        .filter((m) => wanted.has(m.id) && m.userId)
        .map((m) => ({ userId: m.userId!, balance: m.balance }));
    } else {
      people = (
        await db.user.findMany({ where: { id: { in: unique } }, select: { id: true, balance: true } })
      ).map((u) => ({ userId: u.id, balance: Number(u.balance) }));
    }
    if (!people.length) return 0;

    const users = await db.user.findMany({
      where: { id: { in: people.map((p) => p.userId) } },
      select: {
        id: true,
        role: true,
        betaTester: true,
        notifyPush: true,
        pushBalanceChange: true,
        pushSubscriptions: true,
      },
    });
    // Mesma regra do "Avisar todos": enquanto o beta não foi liberado, só
    // gerentes e beta testers recebem
    const betaOpen = await isBetaOpen();
    const byId = new Map(
      users
        .filter(
          (u) => betaOpen || u.betaTester || roleHierarchy[u.role] >= roleHierarchy[MANAGER_ROLE],
        )
        .map((u) => [u.id, u]),
    );

    const area = kind == "FACCA" ? "FACCA" : "Marketplace";
    const slug = kind == "FACCA" ? "facca" : "mp";
    const notices: NewNotice[] = [];
    const pushes: { target: PushTarget; payload: PushPayload }[] = [];
    for (const person of people) {
      const user = byId.get(person.userId);
      if (!user) continue;
      const owes = person.balance < 0;
      const balance = BRL.format(person.balance);
      notices.push({
        userId: user.id,
        kind: kind == "FACCA" ? "saldo-facca" : "saldo-mp",
        title: `${area} atualizada`,
        body: owes ? `Seu saldo é ${balance}. Toque para pagar.` : `Seu saldo é ${balance}.`,
        path: owes ? `/pix/${slug}` : kind == "FACCA" ? "/facca" : "/mp",
      });
      // A chave "Saldo alterado pela gerência" do perfil vale para FACCA e MP
      const wantsPush = user.notifyPush && user.pushBalanceChange;
      if (!wantsPush || !pushConfigured()) continue;
      const token = owes ? signPixLink({ kind, userId: user.id, amount: -person.balance }) : null;
      const copyUrl = token ? `${siteUrl()}/pix/copiar?t=${token}` : `${siteUrl()}/pix/${slug}`;
      for (const sub of user.pushSubscriptions) {
        pushes.push({
          target: sub,
          payload: {
            title: `${area} atualizada`,
            body: owes ? `Seu saldo é ${balance}. Toque para copiar o Pix.` : `Seu saldo é ${balance}.`,
            url: kind == "FACCA" ? `${siteUrl()}/facca` : `${siteUrl()}/mp`,
            pixUrl: owes ? copyUrl : undefined,
          },
        });
      }
    }

    await recordNotices(notices);
    if (!pushes.length) return 0;
    const result = await sendPushes(pushes);
    if (result.gone.length) {
      await db.pushSubscription.deleteMany({ where: { endpoint: { in: result.gone } } });
    }
    return result.sent;
  } catch (e) {
    console.error("Aviso de saldo falhou: " + e);
    return 0;
  }
};
