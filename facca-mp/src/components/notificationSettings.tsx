"use client";
import { useEffect, useState } from "react";
import { BellIcon } from "lucide-react";
import { Card } from "./ui/card";
import { Switch } from "./ui/switch";
import { toast } from "@/hooks/use-toast";
import {
  disableMyPush,
  getMyNotificationPrefs,
  NotificationKey,
  NotificationPrefs,
  savePushSubscription,
  setMyNotificationPref,
} from "@/app/utils/db/notifications";

const urlBase64ToUint8Array = (base64: string) => {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/** Ativa os avisos neste navegador (pede a permissão). */
export const subscribeThisDevice = async () => {
  const key = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!key || !("serviceWorker" in navigator) || !("PushManager" in window)) {
    return "Este navegador não recebe notificações.";
  }
  const permission = await Notification.requestPermission();
  if (permission != "granted") return "As notificações estão bloqueadas no navegador.";
  const registration = await navigator.serviceWorker.ready;
  const sub = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(key),
  });
  const result = await savePushSubscription(JSON.parse(JSON.stringify(sub)));
  return result.ok ? null : result.error;
};

const balanceRows: { label: string; email: NotificationKey; push: NotificationKey }[] = [
  { label: "FACCA atualizada", email: "emailFacca", push: "pushFacca" },
  { label: "Marketplace atualizado", email: "emailMp", push: "pushMp" },
];

const approvalRows: { label: string; push: NotificationKey }[] = [
  { label: "Afastamento para aprovar", push: "pushApproveAbsence" },
  { label: "Reembolso para aprovar", push: "pushApproveRefund" },
  { label: "Dispositivo do Wi-Fi para aprovar", push: "pushApproveMac" },
  { label: "Ligação de conta à FACCA para aprovar", push: "pushApproveLink" },
];

// Opções de aviso no perfil: a pessoa escolhe cada tipo, por email e por push.
const NotificationSettings = () => {
  const [prefs, setPrefs] = useState<NotificationPrefs | null>();

  const load = () => getMyNotificationPrefs().then(setPrefs);
  useEffect(() => {
    load();
  }, []);

  if (!prefs) return <></>;
  const deviceOn = prefs.push && prefs.pushDevices > 0;

  const fail = (description?: string) =>
    toast({ variant: "destructive", title: "Notificações", description });

  const turnOnDevice = async () => {
    const error = await subscribeThisDevice();
    if (error) {
      fail(error);
      return false;
    }
    return true;
  };

  const handleDevice = async (on: boolean) => {
    if (on) {
      if (await turnOnDevice()) toast({ title: "Notificações ativadas neste aparelho" });
    } else {
      const result = await disableMyPush();
      if (!result.ok) fail(result.error);
    }
    load();
  };

  const handleType = async (key: NotificationKey, on: boolean) => {
    // Ligar um aviso por push sem aparelho ativo: pede a permissão antes
    if (on && key.startsWith("push") && !deviceOn && !(await turnOnDevice())) return;
    const result = await setMyNotificationPref(key, on);
    if (!result.ok) fail(result.error);
    load();
  };

  const pushCell = (key: NotificationKey) =>
    prefs.pushAvailable ? (
      <Switch
        checked={deviceOn && prefs.types[key]}
        onCheckedChange={(on) => handleType(key, on)}
        aria-label="Push"
      />
    ) : (
      <span className="text-xs text-muted-foreground">—</span>
    );

  return (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <BellIcon className="size-4" /> Avisos
      </h2>
      {prefs.pushAvailable ? (
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>
            Notificações neste aparelho
            <span className="block text-xs text-muted-foreground">
              {deviceOn
                ? `Ativas em ${prefs.pushDevices} aparelho(s). Ligue de novo para incluir este.`
                : "Ligue para receber notificações no celular."}
            </span>
          </span>
          <Switch checked={deviceOn} onCheckedChange={handleDevice} />
        </label>
      ) : (
        <></>
      )}
      <table className="w-full text-sm">
        <thead>
          <tr className="text-xs text-muted-foreground">
            <th className="text-left font-normal">Aviso</th>
            <th className="w-16 font-normal">Email</th>
            <th className="w-16 font-normal">Push</th>
          </tr>
        </thead>
        <tbody>
          {balanceRows.map((row) => (
            <tr key={row.label}>
              <td className="py-1">{row.label}</td>
              <td className="text-center">
                <Switch
                  checked={prefs.types[row.email]}
                  onCheckedChange={(on) => handleType(row.email, on)}
                  aria-label="Email"
                />
              </td>
              <td className="text-center">{pushCell(row.push)}</td>
            </tr>
          ))}
          <tr>
            <td className="py-1">Saldo alterado pela gerência</td>
            <td />
            <td className="text-center">{pushCell("pushBalanceChange")}</td>
          </tr>
          <tr>
            <td className="py-1">Mensagens da gerência</td>
            <td />
            <td className="text-center">{pushCell("pushMessages")}</td>
          </tr>
          {prefs.isManager
            ? approvalRows.map((row) => (
                <tr key={row.label}>
                  <td className="py-1">
                    {row.label}
                    <span className="block text-xs text-muted-foreground">Gerência</span>
                  </td>
                  <td />
                  <td className="text-center">{pushCell(row.push)}</td>
                </tr>
              ))
            : null}
        </tbody>
      </table>
    </Card>
  );
};

export default NotificationSettings;
