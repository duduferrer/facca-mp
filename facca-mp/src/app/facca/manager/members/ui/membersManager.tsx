"use client";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { toast } from "@/hooks/use-toast";
import {
  applyMemberLinks,
  createFaccaMembers,
  deleteFaccaMember,
  getMemberLinkSuggestions,
  getFaccaMembers,
  ManagedMember,
  updateFaccaMember,
} from "@/app/utils/db/facca/members";
import { getMergeUsers } from "@/app/utils/db/mergeUsers";
import LinkSuggestionsCard from "@/components/linkSuggestionsCard";

interface UserOption {
  id: string;
  name: string | null;
  email: string | null;
}

const selectClass =
  "h-10 w-full rounded-md border border-input bg-background px-2 text-sm";

const thisMonth = () => new Date().toISOString().slice(0, 7);

const MemberRow = ({
  member,
  users,
  onChange,
}: {
  member: ManagedMember;
  users: UserOption[];
  onChange: () => void;
}) => {
  const [name, setName] = useState(member.name);
  const [activeFrom, setActiveFrom] = useState(member.activeFrom);
  const [activeUntil, setActiveUntil] = useState(member.activeUntil ?? "");
  const [userId, setUserId] = useState(member.user?.id ?? "");
  const [isLoading, setLoading] = useState(false);
  const changed =
    name != member.name ||
    activeFrom != member.activeFrom ||
    activeUntil != (member.activeUntil ?? "") ||
    userId != (member.user?.id ?? "");

  const handleSave = async () => {
    if (isLoading) return;
    setLoading(true);
    const result = await updateFaccaMember(member.id, {
      name,
      activeFrom,
      activeUntil,
      userId,
    });
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({ title: "Membro salvo" });
    onChange();
  };

  const handleDelete = async () => {
    const result = await deleteFaccaMember(member.id);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    onChange();
  };

  return (
    <Card className="grid gap-2 p-3 md:grid-cols-[1.2fr_0.8fr_0.8fr_1.5fr_auto]">
      <label className="text-xs">
        Nome
        <Input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="text-xs">
        Entrada
        <Input
          type="month"
          value={activeFrom}
          onChange={(e) => setActiveFrom(e.target.value)}
        />
      </label>
      <label className="text-xs">
        Saída
        <Input
          type="month"
          value={activeUntil}
          onChange={(e) => setActiveUntil(e.target.value)}
        />
      </label>
      <label className="text-xs">
        Conta no site
        <select
          className={selectClass}
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
        >
          <option value="">Sem conta</option>
          {users.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name ?? "Sem nome"} ({user.email ?? "sem email"})
            </option>
          ))}
        </select>
      </label>
      <div className="flex items-end gap-2">
        <Button onClick={handleSave} disabled={!changed || isLoading}>
          Salvar
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button variant="outline">Apagar</Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogTitle>Apagar {member.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Os afastamentos, pagamentos e o saldo inicial desse membro também serão apagados. Para quem
              saiu, prefira preencher o mês de saída.
            </AlertDialogDescription>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Apagar</AlertDialogAction>
          </AlertDialogContent>
        </AlertDialog>
      </div>
    </Card>
  );
};

const MembersManager = () => {
  const [members, setMembers] = useState<ManagedMember[]>();
  const [users, setUsers] = useState<UserOption[]>([]);
  const [names, setNames] = useState("");
  const [activeFrom, setActiveFrom] = useState(thisMonth());
  const [isLoading, setLoading] = useState(false);

  const load = () => getFaccaMembers().then(setMembers);
  useEffect(() => {
    load();
    getMergeUsers().then((list) => setUsers(list ?? []));
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setLoading(true);
    const result = await createFaccaMembers(names, activeFrom);
    setLoading(false);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
      return;
    }
    toast({
      title: `${result.created} membro(s) cadastrado(s)`,
      description: result.skipped.length
        ? `Já existiam: ${result.skipped.join(", ")}`
        : undefined,
    });
    setNames("");
    load();
  };

  return (
    <div className="space-y-4 pb-8">
      <LinkSuggestionsCard
        title="Ligar membros às contas Google"
        description="Liga cada membro sem conta à conta do site com o mesmo nome, quando só há uma opção."
        load={async () => {
          const r = await getMemberLinkSuggestions();
          return r
            ? {
                rows: r.sure.map((s) => ({
                  id: `${s.memberId}|${s.userId}`,
                  left: s.memberName,
                  right: `${s.userName ?? "Sem nome"}${s.userEmail ? ` (${s.userEmail})` : ""}`,
                  reason: s.reason,
                })),
                unsure: r.unsure,
                unmatched: r.unmatched,
              }
            : undefined;
        }}
        apply={(ids) =>
          applyMemberLinks(
            ids.map((id) => {
              const [memberId, userId] = id.split("|");
              return { memberId, userId };
            }),
          )
        }
        onDone={load}
      />
      <Card className="p-4">
        <form onSubmit={handleCreate} className="space-y-2">
          <h2 className="font-semibold">Cadastrar membros</h2>
          <textarea
            className="min-h-24 w-full rounded-md border border-input bg-background p-2 text-sm"
            placeholder={"Um nome por linha, como na escala"}
            value={names}
            onChange={(e) => setNames(e.target.value)}
          />
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">
              Paga a partir de
              <Input
                type="month"
                value={activeFrom}
                onChange={(e) => setActiveFrom(e.target.value)}
                required
              />
            </label>
            <Button type="submit" disabled={isLoading}>
              Cadastrar
            </Button>
          </div>
        </form>
      </Card>
      {members === undefined ? (
        <p className="text-center text-sm">Carregando…</p>
      ) : members.length ? (
        members.map((member) => (
          <MemberRow
            key={`${member.id}-${member.name}-${member.activeFrom}-${member.activeUntil}-${member.user?.id}`}
            member={member}
            users={users}
            onChange={load}
          />
        ))
      ) : (
        <p className="text-center text-sm">Nenhum membro cadastrado.</p>
      )}
    </div>
  );
};

export default MembersManager;
