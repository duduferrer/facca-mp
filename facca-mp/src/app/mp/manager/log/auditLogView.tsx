"use client";
import { Fragment, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { AuditRow, getAuditLog } from "@/app/utils/db/auditLog";

const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", {
    timeZone: "America/Sao_Paulo",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

/** Registro de tudo o que mudou no site. Só gerentes. */
const AuditLogView = () => {
  const [data, setData] = useState<{ rows: AuditRow[]; total: number; pageSize: number } | null>();
  const [page, setPage] = useState(0);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [onlyErrors, setOnlyErrors] = useState(false);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    getAuditLog(page, query, onlyErrors).then((r) => setData(r ?? null));
  }, [page, query, onlyErrors]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <div className="space-y-3 pb-8 text-sm">
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(0);
          setQuery(search);
        }}
      >
        <Input
          className="h-9 max-w-xs"
          placeholder="Procurar ação ou pessoa"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button size="sm" type="submit">
          Procurar
        </Button>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={onlyErrors}
            onChange={(e) => {
              setPage(0);
              setOnlyErrors(e.target.checked);
            }}
          />
          Só erros
        </label>
      </form>
      {data === undefined ? (
        <p>Carregando…</p>
      ) : data === null ? (
        <p>Sem permissão.</p>
      ) : !data.rows.length ? (
        <p className="text-secondary-foreground">Nada no registro.</p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b text-left">
                  <th className="py-1 pr-2">Quando</th>
                  <th className="py-1 pr-2">Ação</th>
                  <th className="py-1 pr-2">Quem fez</th>
                  <th className="py-1 pr-2">Quem sofreu</th>
                  <th className="py-1 pr-2">Sistema</th>
                  <th className="py-1">Erro</th>
                </tr>
              </thead>
              <tbody>
                {data.rows.map((row) => (
                  <Fragment key={row.id}>
                    <tr
                      className={`cursor-pointer border-b align-top ${row.error ? "text-red-400" : ""}`}
                      onClick={() => setOpen(open == row.id ? null : row.id)}
                    >
                      <td className="whitespace-nowrap py-1 pr-2">{when(row.createdAt)}</td>
                      <td className="py-1 pr-2">{row.action}</td>
                      <td className="py-1 pr-2">{row.actorName ?? "—"}</td>
                      <td className="py-1 pr-2">
                        {row.targetName ?? "—"}
                        {row.targetType ? (
                          <span className="text-muted-foreground"> ({row.targetType})</span>
                        ) : (
                          <></>
                        )}
                      </td>
                      <td className="py-1 pr-2">{row.os ?? "—"}</td>
                      <td className="py-1">{row.error ?? ""}</td>
                    </tr>
                    {open == row.id && row.details ? (
                      <tr className="border-b">
                        <td colSpan={6} className="break-all py-1 text-xs text-muted-foreground">
                          {row.details}
                        </td>
                      </tr>
                    ) : (
                      <></>
                    )}
                  </Fragment>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={page == 0}
              onClick={() => setPage(page - 1)}
            >
              Anterior
            </Button>
            <span>
              Página {page + 1} de {pages} · {data.total} registros
            </span>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pages - 1}
              onClick={() => setPage(page + 1)}
            >
              Próxima
            </Button>
          </div>
        </>
      )}
    </div>
  );
};

export default AuditLogView;
