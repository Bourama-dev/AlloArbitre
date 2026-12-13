/**
 * Notifications de désignation (Web Push, PWA).
 *
 * Chaque nouvelle désignation crée une ligne « Notification » en attente (trigger
 * en base). Rien n'est envoyé tant qu'un admin ne l'a pas validée depuis
 * /admin/notifications. Les clés VAPID sont générées une fois et gardées en base
 * (table PushConfig, inaccessible hors clé serveur) : aucune variable à
 * configurer sur l'hébergeur.
 */
import webpush from "web-push";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { appUrl } from "@/lib/app-url";

type VapidKeys = { publicKey: string; privateKey: string };

let cachedKeys: VapidKeys | null = null;

export async function getVapidKeys(): Promise<VapidKeys> {
  if (cachedKeys) return cachedKeys;
  const { data, error } = await supabaseAdmin.from("PushConfig").select("publicKey, privateKey").eq("id", 1).maybeSingle();
  if (error) throw error;
  if (data) {
    cachedKeys = { publicKey: data.publicKey as string, privateKey: data.privateKey as string };
    return cachedKeys;
  }
  const generated = webpush.generateVAPIDKeys();
  // Deux premiers appels simultanés : un seul insert gagne, on relit ensuite la valeur gardée.
  await supabaseAdmin.from("PushConfig").upsert({ id: 1, ...generated }, { onConflict: "id", ignoreDuplicates: true });
  const { data: stored, error: readError } = await supabaseAdmin
    .from("PushConfig")
    .select("publicKey, privateKey")
    .eq("id", 1)
    .single();
  if (readError) throw readError;
  cachedKeys = { publicKey: stored.publicKey as string, privateKey: stored.privateKey as string };
  return cachedKeys;
}

export type PushPayload = { title: string; body: string; url: string; tag?: string };

/** Envoie à tous les appareils de l'arbitre. Les abonnements expirés (404/410) sont supprimés. */
export async function sendToReferee(refereeId: string, payload: PushPayload): Promise<{ sent: number; devices: number }> {
  const { data: subs, error } = await supabaseAdmin
    .from("PushSubscription")
    .select("id, endpoint, p256dh, auth")
    .eq("refereeId", refereeId);
  if (error) throw error;
  if (!subs || subs.length === 0) return { sent: 0, devices: 0 };

  const keys = await getVapidKeys();
  const base = appUrl();
  const options = {
    vapidDetails: { subject: base.startsWith("https://") ? base : "mailto:contact@alloarbitre.invalid", ...keys },
    TTL: 7 * 24 * 3600,
  };
  const body = JSON.stringify({ ...payload, url: payload.url.startsWith("http") ? payload.url : `${base}${payload.url}` });

  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint as string, keys: { p256dh: s.p256dh as string, auth: s.auth as string } }, body, options);
      sent++;
      await supabaseAdmin.from("PushSubscription").update({ lastSuccessAt: new Date().toISOString() }).eq("id", s.id);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await supabaseAdmin.from("PushSubscription").delete().eq("id", s.id);
      } else {
        console.error("[push] envoi :", status, err instanceof Error ? err.message : err);
      }
    }
  }
  return { sent, devices: subs.length };
}

const DAYS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const TEAM_NUMBER = /\s*\(\d+\)\s*$/;

/** Texte d'une notification de désignation (dates du gymnase stockées en UTC). */
export function designationMessage(m: {
  date: string | Date;
  homeTeam: string;
  awayTeam: string;
  venue: string | null;
  city: string | null;
  division: string | null;
}): PushPayload {
  const d = new Date(m.date);
  const when = `${DAYS[d.getUTCDay()]} ${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")} à ${String(d.getUTCHours()).padStart(2, "0")}h${String(d.getUTCMinutes()).padStart(2, "0")}`;
  const teams = `${m.homeTeam.replace(TEAM_NUMBER, "")} – ${m.awayTeam.replace(TEAM_NUMBER, "")}`;
  const place = [m.venue, m.city].filter(Boolean).join(", ");
  return {
    title: "🏀 Nouvelle désignation",
    body: `${when}${m.division ? ` · ${m.division}` : ""}\n${teams}${place ? `\n${place}` : ""}`,
    url: "/espace#sec-matchs",
  };
}
