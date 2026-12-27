// Avisos da xícara do cabeçalho. Grava o mesmo que vai por push e email, para
// a pessoa ver depois, mesmo com o push desligado. Só do servidor; nunca derruba
// quem chamou (um erro aqui só vai para o log).
import { db } from "@/lib/prisma";

export type NoticeKind = "saldo-facca" | "saldo-mp" | "mensagem" | "aprovacao";

export type NewNotice = {
  userId: string;
  kind: NoticeKind;
  title: string;
  body: string;
  /** Caminho dentro do site, ex.: "/pix/facca". */
  path: string;
};

export const recordNotices = async (notices: NewNotice[]) => {
  if (!notices.length) return 0;
  try {
    const { count } = await db.notice.createMany({
      data: notices.map((n) => ({
        userId: n.userId,
        kind: n.kind,
        title: n.title.slice(0, 200),
        body: n.body.slice(0, 1000),
        path: n.path.startsWith("/") ? n.path : "/mp",
      })),
    });
    return count;
  } catch (e) {
    console.error("Gravar avisos falhou: " + e);
    return 0;
  }
};
