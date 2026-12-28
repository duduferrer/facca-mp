"use server";
import { db } from "@/lib/prisma";
import { getManager } from "@/lib/auth";
import { FaccaOpType, UserOpType } from "@prisma/client";
import { applyPayIntent } from "./payIntentsApply";
import { audit, userTarget } from "@/lib/audit";
import { todayDateInBrazil } from "@/lib/faccaFees";
import { notifyBalanceChange } from "@/lib/balanceNotice";

interface OperationProps {
  value: number;
  observation: string;
  transactionBy: string;
}

export interface FaccaOperationProps extends OperationProps {
  type: FaccaOpType;
  isMP: Boolean;
}

export interface UserOperationProps extends OperationProps {
  userId: string;
  type: UserOpType;
  // Pagamento (crédito): itens de "pagar para alguém" dessa pessoa que recebem baixa
  intentIds?: string[];
}

type Props = UserOperationProps | FaccaOperationProps;

const createFinancialOp = async (props: Props) => {
  const manager = await getManager();
  if (!manager) return false;
  //  USER - FinancialOperation
  if ("userId" in props) {
    const action = props.type === "REFUND" ? "mp.saldo.adicionar" : "mp.saldo.remover";
    const ids =
      props.type === "REFUND" && Array.isArray(props.intentIds)
        ? props.intentIds.map(String).slice(0, 50)
        : [];
    const done: string[] = [];
    try {
      await db.$transaction(async (tx) => {
        await tx.financialOperation.create({
          data: {
            type: props.type,
            value: props.value,
            observation: props.observation,
            transactionBy: manager.id,
            userID: props.userId,
          },
        });
        await tx.user.update({
          where: { id: props.userId },
          data: {
            balance:
              props.type === "REFUND" ? { increment: props.value } : { decrement: props.value },
          },
        });
        for (const intentId of ids) {
          if (await applyPayIntent(tx, intentId, { userId: props.userId }, manager.id)) {
            done.push(intentId);
          }
        }
      });
      await audit({
        action,
        target: await userTarget(props.userId),
        details: { valor: props.value, observacao: props.observation, pagarParaAlguem: done },
      });
      // Push e aviso na xícara com o saldo novo do MP
      await notifyBalanceChange("MP", [props.userId]);
      return true;
    } catch (e) {
      console.log(e + " Nao foi possivel criar transacao");
      await audit({ action, target: await userTarget(props.userId), error: e });
      return false;
    }
  }

  //   FACCAOperation
  if ("isMP" in props) {
    try {
      await db.fACCAOperation.create({
        data: {
          date: todayDateInBrazil(),
          type: props.type,
          isMP: Boolean(props.isMP),
          value: props.value,
          observation: props.observation,
          transactionBy: manager.id,
        },
      });
      await audit({
        action: props.type === "INCOME" ? "caixa.entrada" : "caixa.saida",
        target: { type: "caixa", name: props.isMP ? "MP" : "FACCA" },
        details: { valor: props.value, observacao: props.observation },
      });
      return true;
    } catch (e) {
      console.log(e + " Nao foi possivel criar transacao");
      await audit({ action: props.type === "INCOME" ? "caixa.entrada" : "caixa.saida", error: e });
      return false;
    }
  }
};

export default createFinancialOp;
