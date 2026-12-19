"use client";
import { BRL } from "@/app/utils/convertAsCurrency";
import {
  getMergePreview,
  getMergeUsers,
  MergeUserInfo,
  mergeUsers,
} from "@/app/utils/db/mergeUsers";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { toast } from "@/hooks/use-toast";
import { useEffect, useState } from "react";

interface UserOption {
  id: string;
  name: string | null;
  email: string | null;
}

const selectClass =
  "h-9 w-full rounded-md border border-input bg-background px-2 text-sm";

const label = (user: UserOption) =>
  `${user.name ?? "Sem nome"} (${user.email ?? "sem email"})`;

const InfoCard = ({ title, info }: { title: string; info: MergeUserInfo }) => (
  <Card className="p-3 text-sm space-y-1">
    <p className="font-semibold">{title}</p>
    <p>{info.name ?? "Sem nome"}</p>
    <p className="text-muted-foreground break-all">{info.email}</p>
    <p>
      Saldo:{" "}
      <span className={info.balance < 0 ? "text-red-600" : ""}>
        {BRL.format(info.balance)}
      </span>
    </p>
    <p>Logins Google: {info.googleLogins}</p>
    <p>Compras: {info.orders}</p>
    <p>Lançamentos no extrato: {info.operations}</p>
    <p>
      Tipo: {info.role} · {info.member ? "Membro FACCA" : "Não membro"}
    </p>
  </Card>
);

const AccountMerger = () => {
  const [users, setUsers] = useState<UserOption[]>([]);
  const [baseId, setBaseId] = useState("");
  const [otherId, setOtherId] = useState("");
  const [preview, setPreview] = useState<{
    base: MergeUserInfo;
    other: MergeUserInfo;
  }>();
  const [isLoading, setLoading] = useState(false);

  const loadUsers = () => getMergeUsers().then(setUsers);
  useEffect(() => {
    loadUsers();
  }, []);

  useEffect(() => {
    setPreview(undefined);
    if (baseId && otherId && baseId != otherId) {
      getMergePreview(baseId, otherId).then(setPreview);
    }
  }, [baseId, otherId]);

  const handleMergeClick = async () => {
    if (isLoading || !preview) return;
    setLoading(true);
    const result = await mergeUsers(baseId, otherId);
    setLoading(false);
    if (result.ok) {
      toast({ title: "Contas juntadas!" });
      setOtherId("");
      loadUsers();
    } else {
      toast({ variant: "destructive", title: result.error });
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <p className="text-sm">
        Escolha a conta base da pessoa e a outra conta dela. Depois de juntar,
        ela pode entrar com qualquer um dos emails Google e sempre cai na
        conta base. Dá para repetir sempre que ela entrar com uma conta nova.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="text-sm space-y-1">
          <p className="font-semibold">Conta base (fica)</p>
          <select
            className={selectClass}
            value={baseId}
            onChange={(e) => setBaseId(e.target.value)}
          >
            <option value="">Escolha</option>
            {users.map((user) => (
              <option key={user.id} value={user.id}>
                {label(user)}
              </option>
            ))}
          </select>
        </div>
        <div className="text-sm space-y-1">
          <p className="font-semibold">Outra conta (é apagada)</p>
          <select
            className={selectClass}
            value={otherId}
            onChange={(e) => setOtherId(e.target.value)}
          >
            <option value="">Escolha</option>
            {users
              .filter((user) => user.id != baseId)
              .map((user) => (
                <option key={user.id} value={user.id}>
                  {label(user)}
                </option>
              ))}
          </select>
        </div>
      </div>

      {preview ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2">
            <InfoCard title="Conta base" info={preview.base} />
            <InfoCard title="Outra conta" info={preview.other} />
          </div>
          <Card className="p-3 text-sm">
            Depois de juntar, a conta base fica com saldo de{" "}
            <span className="font-semibold">
              {BRL.format(preview.base.balance + preview.other.balance)}
            </span>
            , {preview.base.orders + preview.other.orders} compras e{" "}
            {preview.base.googleLogins + preview.other.googleLogins} logins
            Google. Nome, email, foto, tipo e membro continuam os da conta base.
          </Card>
          <div className="flex justify-end">
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button variant={"destructive"} disabled={isLoading}>
                  {isLoading ? "Juntando..." : "Juntar contas"}
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogTitle>Juntar as contas?</AlertDialogTitle>
                <AlertDialogDescription>
                  Tudo de {preview.other.email} vai para{" "}
                  {preview.base.email}, e a conta {preview.other.email} é
                  apagada. Não dá para desfazer pelo site.
                </AlertDialogDescription>
                <div className="flex justify-end gap-2">
                  <AlertDialogCancel>Cancelar</AlertDialogCancel>
                  <AlertDialogAction onClick={handleMergeClick}>
                    Juntar
                  </AlertDialogAction>
                </div>
              </AlertDialogContent>
            </AlertDialog>
          </div>
        </>
      ) : (
        <></>
      )}
    </div>
  );
};

export default AccountMerger;
