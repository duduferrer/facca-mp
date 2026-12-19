"use client";
import { useEffect, useState } from "react";
import { BellIcon } from "lucide-react";
import { Card } from "./ui/card";
import { Switch } from "./ui/switch";
import { toast } from "@/hooks/use-toast";
import {
  getMyNotificationPrefs,
  NotificationPrefs,
  savePushSubscription,
  setMyManagerPush,
  setMyNotificationPrefs,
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

// Opções de aviso no perfil. Ligadas por padrão; a pessoa pode desligar.
const NotificationSettings = () => {
  const [prefs, setPrefs] = useState<NotificationPrefs | null>();

  const load = () => getMyNotificationPrefs().then(setPrefs);
  useEffect(() => {
    load();
  }, []);

  if (!prefs) return <></>;

  const save = async (next: { email: boolean; push: boolean }) => {
    const result = await setMyNotificationPrefs(next);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
    }
    load();
  };

  const handlePush = async (on: boolean) => {
    if (on) {
      const error = await subscribeThisDevice();
      if (error) {
        toast({ variant: "destructive", title: "Notificações", description: error });
        return;
      }
      toast({ title: "Notificações ativadas neste aparelho" });
      load();
    } else {
      await save({ email: prefs.email, push: false });
    }
  };

  const handleManagerPush = async (on: boolean) => {
    if (on && !(prefs.push && prefs.pushDevices > 0)) {
      const error = await subscribeThisDevice();
      if (error) {
        toast({ variant: "destructive", title: "Notificações", description: error });
        return;
      }
    }
    const result = await setMyManagerPush(on);
    if (!result.ok) {
      toast({ variant: "destructive", title: "Erro", description: result.error });
    }
    load();
  };

  return (
    <Card className="space-y-3 p-4">
      <h2 className="flex items-center gap-2 font-semibold">
        <BellIcon className="size-4" /> Avisos de saldo
      </h2>
      <label className="flex items-center justify-between gap-2 text-sm">
        Receber por email
        <Switch
          checked={prefs.email}
          onCheckedChange={(email) => save({ email, push: prefs.push })}
        />
      </label>
      {prefs.pushAvailable ? (
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>
            Notificações no celular
            <span className="block text-xs text-muted-foreground">
              {prefs.push && prefs.pushDevices
                ? `Ativas em ${prefs.pushDevices} aparelho(s). Ligue de novo para ativar neste.`
                : "Ligue para ativar neste aparelho."}
            </span>
          </span>
          <Switch
            checked={prefs.push && prefs.pushDevices > 0}
            onCheckedChange={handlePush}
          />
        </label>
      ) : (
        <></>
      )}
      {prefs.isManager && prefs.pushAvailable ? (
        <label className="flex items-center justify-between gap-2 text-sm">
          <span>
            Gerência: avisar quando houver algo para aprovar
            <span className="block text-xs text-muted-foreground">
              Afastamentos, reembolsos e dispositivos do Wi-Fi.
            </span>
          </span>
          <Switch checked={prefs.managerPush} onCheckedChange={handleManagerPush} />
        </label>
      ) : (
        <></>
      )}
    </Card>
  );
};

export default NotificationSettings;
