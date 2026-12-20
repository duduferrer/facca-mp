"use client";
import { Fragment, useState } from "react";
import { BRL } from "@/app/utils/convertAsCurrency";
import { MONTHS } from "@/lib/faccaFees";
import type { OverviewMember } from "@/app/utils/db/facca/overview";

const money = (value: number | null) => (value === null ? "–" : BRL.format(value));
const balanceClass = (value: number) =>
  value < 0 ? "text-destructive" : value > 0 ? "text-success" : "";
const br = (day: string) => day.split("-").reverse().join("/");

// Mensalidades de todos; tocar no nome mostra os pagamentos de cada mês.
const MembersTable = ({
  members,
  year,
  meId,
}: {
  members: OverviewMember[];
  year: number;
  meId?: string;
}) => {
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <div className="overflow-x-auto">
      <table className="w-full whitespace-nowrap text-sm">
        <thead>
          <tr className="border-b text-left">
            <th className="sticky left-0 bg-card py-1 pr-3">Nome</th>
            {MONTHS.map((month) => (
              <th key={month} className="px-2 py-1 text-right">
                {month.slice(0, 3)}
              </th>
            ))}
            <th className="px-2 py-1 text-right">Total</th>
            <th className="px-2 py-1 text-right">Saldo hoje</th>
          </tr>
        </thead>
        <tbody>
          {members.map((member) => {
            const open = openId == member.id;
            const byMonth = MONTHS.map((month, i) => ({
              month,
              payments: member.payments.filter((p) => Number(p.date.slice(5, 7)) == i + 1),
            })).filter((m) => m.payments.length);
            return (
              <Fragment key={member.id}>
                <tr
                  className={`border-b last:border-0 ${member.id == meId ? "font-semibold" : ""}`}
                >
                  <td className="sticky left-0 bg-card py-1 pr-3">
                    <button
                      type="button"
                      className="text-left underline decoration-dotted underline-offset-4"
                      aria-expanded={open}
                      onClick={() => setOpenId(open ? null : member.id)}
                    >
                      {member.name}
                    </button>
                  </td>
                  {member.fees.map((fee, i) => (
                    <td key={i} className="px-2 py-1 text-right">
                      {money(fee)}
                    </td>
                  ))}
                  <td className="px-2 py-1 text-right">{BRL.format(member.total)}</td>
                  <td className={`px-2 py-1 text-right ${balanceClass(member.balance)}`}>
                    {BRL.format(member.balance)}
                  </td>
                </tr>
                {open ? (
                  <tr className="border-b bg-secondary/40">
                    <td colSpan={15} className="sticky left-0 px-3 py-2 font-normal">
                      <p className="mb-1 font-semibold">
                        Pagamentos de {member.name} em {year}
                      </p>
                      {byMonth.length ? (
                        <ul className="space-y-0.5">
                          {byMonth.map((m) => (
                            <li key={m.month}>
                              <span className="inline-block w-24">{m.month}</span>
                              {m.payments
                                .map((p) => `${br(p.date)} ${BRL.format(p.value)}`)
                                .join(" · ")}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <p className="text-secondary-foreground">Nenhum pagamento neste ano.</p>
                      )}
                    </td>
                  </tr>
                ) : (
                  <></>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default MembersTable;
