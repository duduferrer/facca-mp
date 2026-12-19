"use client";
import { BRL } from "@/app/utils/convertAsCurrency";
import getUserOperations, {
  UserOperations,
} from "@/app/utils/db/getUserOperations";
import { getMergeUsers } from "@/app/utils/db/mergeUsers";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useEffect, useState } from "react";

interface UserOption {
  id: string;
  name: string | null;
  email: string | null;
}

const PAGE = 50;

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

const formatDate = (date: Date) =>
  new Date(date).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

const UserStatements = () => {
  const [users, setUsers] = useState<UserOption[]>([]);
  const [userId, setUserId] = useState("");
  const [limit, setLimit] = useState(PAGE);
  const [data, setData] = useState<UserOperations | null>(null);
  const [isLoading, setLoading] = useState(false);

  useEffect(() => {
    getMergeUsers().then(setUsers);
  }, []);

  useEffect(() => {
    if (!userId) {
      setData(null);
      return;
    }
    setLoading(true);
    getUserOperations(userId, limit).then((result) => {
      setData(result ?? null);
      setLoading(false);
    });
  }, [userId, limit]);

  return (
    <div className="space-y-4 pb-6">
      <select
        className={selectClass}
        value={userId}
        onChange={(e) => {
          setLimit(PAGE);
          setUserId(e.target.value);
        }}
      >
        <option value="">Escolha um usuário</option>
        {users.map((user) => (
          <option key={user.id} value={user.id}>
            {user.name ?? "Sem nome"} ({user.email ?? "sem email"})
          </option>
        ))}
      </select>

      {data ? (
        <>
          <p className="text-sm">
            Saldo atual:{" "}
            <span
              className={`font-semibold ${data.balance < 0 ? "text-red-600" : ""}`}
            >
              {BRL.format(data.balance)}
            </span>
          </p>
          {data.operations.length == 0 ? (
            <p className="text-sm">Nenhum lançamento para este usuário.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Data</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead>Observação</TableHead>
                  <TableHead className="hidden sm:table-cell">
                    Lançado por
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.operations.map((op) => (
                  <TableRow key={op.id}>
                    <TableCell className="text-nowrap">
                      {formatDate(op.date)}
                    </TableCell>
                    <TableCell
                      className={`text-right text-nowrap ${
                        op.type == "REFUND" ? "text-green-500" : "text-red-500"
                      }`}
                    >
                      {op.type == "REFUND" ? "+" : "-"}
                      {BRL.format(op.value)}
                    </TableCell>
                    <TableCell className="max-w-64 break-words">
                      {op.observation}
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      {op.transactionBy}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          {data.hasMore ? (
            <div className="flex justify-center">
              <Button
                variant={"outline"}
                disabled={isLoading}
                onClick={() => setLimit(limit + PAGE)}
              >
                {isLoading ? "Carregando..." : "Mostrar mais"}
              </Button>
            </div>
          ) : (
            <></>
          )}
        </>
      ) : isLoading ? (
        <p className="text-sm">Carregando...</p>
      ) : (
        <></>
      )}
    </div>
  );
};

export default UserStatements;
