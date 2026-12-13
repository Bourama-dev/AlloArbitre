"use client";

import { useEffect, useState } from "react";
import { getPushPublicKey, removePushSubscription, savePushSubscription } from "@/lib/actions/push-actions";

type State = "loading" | "unsupported" | "ios-install" | "denied" | "off" | "on" | "busy";

function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

function isIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent);
}
function isStandalone() {
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** Activation des notifications de désignation sur l'appareil de l'arbitre. */
export function PushOptIn() {
  const [state, setState] = useState<State>("loading");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        // Sur iPhone, les notifications ne marchent que depuis l'application ajoutée à l'écran d'accueil.
        setState(isIos() && !isStandalone() ? "ios-install" : "unsupported");
        return;
      }
      if (Notification.permission === "denied") {
        setState("denied");
        return;
      }
      const reg = await navigator.serviceWorker.register("/sw.js");
      const sub = await reg.pushManager.getSubscription();
      setState(sub ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  async function enable() {
    setError(null);
    setState("busy");
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState(permission === "denied" ? "denied" : "off");
        return;
      }
      const key = await getPushPublicKey();
      if (!key) throw new Error("Session expirée : reconnectez-vous.");
      const reg = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;
      const sub =
        (await reg.pushManager.getSubscription()) ??
        (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(key) }));
      const json = sub.toJSON() as { endpoint: string; keys: { p256dh: string; auth: string } };
      const res = await savePushSubscription({ ...json, userAgent: navigator.userAgent });
      if (!res.ok) throw new Error(res.error ?? "Enregistrement impossible.");
      setState("on");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Activation impossible.");
      setState("off");
    }
  }

  async function disable() {
    setState("busy");
    try {
      const reg = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = await reg?.pushManager.getSubscription();
      if (sub) {
        await removePushSubscription(sub.endpoint);
        await sub.unsubscribe();
      }
      setState("off");
    } catch {
      setState("on");
    }
  }

  if (state === "loading") return null;

  return (
    <section className="card p-4 space-y-2">
      <p className="font-semibold text-sm">🔔 Notifications de désignation</p>
      {state === "on" && (
        <>
          <p className="text-sm text-[var(--success)]">Activées sur cet appareil : vous serez prévenu de vos nouvelles désignations.</p>
          <button type="button" onClick={disable} className="text-xs text-[var(--muted)] underline">
            Désactiver sur cet appareil
          </button>
        </>
      )}
      {(state === "off" || state === "busy") && (
        <>
          <p className="text-sm text-[var(--muted)]">Recevez une notification sur cet appareil quand vous êtes désigné sur un match.</p>
          <button type="button" onClick={enable} disabled={state === "busy"} className="btn btn-primary text-sm">
            {state === "busy" ? "Activation…" : "Activer les notifications"}
          </button>
        </>
      )}
      {state === "ios-install" && (
        <p className="text-sm text-[var(--muted)]">
          Sur iPhone, ajoutez d&apos;abord AlloArbitre à l&apos;écran d&apos;accueil (Safari, bouton Partager, « Sur l&apos;écran
          d&apos;accueil »), puis ouvrez-le depuis l&apos;icône pour activer les notifications.
        </p>
      )}
      {state === "denied" && (
        <p className="text-sm text-[var(--warning)]">
          Les notifications sont bloquées pour ce site. Autorisez-les dans les réglages du navigateur, puis rechargez la page.
        </p>
      )}
      {state === "unsupported" && (
        <p className="text-sm text-[var(--muted)]">Ce navigateur ne permet pas les notifications.</p>
      )}
      {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
    </section>
  );
}
