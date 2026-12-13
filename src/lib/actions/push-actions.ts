"use server";

import { revalidatePath } from "next/cache";
import { getCurrentReferee, getCurrentUser } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { designationMessage, getVapidKeys, sendToReferee } from "@/lib/push";

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

/** Clé publique VAPID, pour abonner le navigateur de l'arbitre connecté. */
export async function getPushPublicKey(): Promise<string | null> {
  const me = await getCurrentReferee();
  if (!me) return null;
  return (await getVapidKeys()).publicKey;
}

export async function savePushSubscription(sub: {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  userAgent?: string;
}): Promise<{ ok: boolean; error?: string }> {
  const me = await getCurrentReferee();
  if (!me) return { ok: false, error: "Non connecté." };
  if (!sub?.endpoint?.startsWith("https://") || !sub.keys?.p256dh || !sub.keys?.auth) {
    return { ok: false, error: "Abonnement invalide." };
  }
  const { error } = await supabaseAdmin.from("PushSubscription").upsert(
    {
      refereeId: me.refereeId,
      endpoint: sub.endpoint,
      p256dh: sub.keys.p256dh,
      auth: sub.keys.auth,
      userAgent: (sub.userAgent ?? "").slice(0, 300) || null,
    },
    { onConflict: "endpoint" }
  );
  if (error) return { ok: false, error: "Enregistrement impossible." };
  return { ok: true };
}

export async function removePushSubscription(endpoint: string): Promise<void> {
  const me = await getCurrentReferee();
  if (!me || !endpoint) return;
  await supabaseAdmin.from("PushSubscription").delete().eq("endpoint", endpoint).eq("refereeId", me.refereeId);
}

export type NotificationDecision = { sent: number; noDevice: number; failed: number; cancelled: number };

/**
 * Validation par un ADMIN (et lui seul) : envoie les notifications choisies,
 * ou les écarte. Une notification déjà traitée n'est jamais renvoyée.
 */
export async function decideNotifications(ids: string[], action: "send" | "dismiss"): Promise<NotificationDecision> {
  const admin = await getCurrentUser();
  if (admin?.role !== "ADMIN") throw new Error("Réservé aux administrateurs.");
  const result: NotificationDecision = { sent: 0, noDevice: 0, failed: 0, cancelled: 0 };
  if (!Array.isArray(ids) || ids.length === 0) return result;

  const { data: rows, error } = await supabaseAdmin
    .from("Notification")
    .select(
      "id, refereeId, match:Match(date, homeTeam, awayTeam, venue, city, cancelled, competitionLevel:CompetitionLevel(label))"
    )
    .in("id", ids.slice(0, 200))
    .eq("status", "pending");
  if (error) throw error;

  const now = new Date().toISOString();
  for (const n of rows ?? []) {
    const match = one(
      n.match as One<{
        date: string;
        homeTeam: string;
        awayTeam: string;
        venue: string | null;
        city: string | null;
        cancelled: boolean;
        competitionLevel: One<{ label: string }>;
      }>
    );
    let status: "sent" | "no_device" | "failed" | "cancelled" = "cancelled";
    let errorText: string | null = null;
    let sentCount = 0;

    if (action === "send" && match && !match.cancelled) {
      try {
        const { sent, devices } = await sendToReferee(
          n.refereeId as string,
          {
            ...designationMessage({ ...match, division: one(match.competitionLevel)?.label ?? null }),
            tag: `designation-${n.id}`,
          }
        );
        sentCount = sent;
        status = devices === 0 ? "no_device" : sent > 0 ? "sent" : "failed";
        if (status === "failed") errorText = "Aucun appareil n'a accepté la notification.";
      } catch (err) {
        status = "failed";
        errorText = err instanceof Error ? err.message.slice(0, 300) : "Erreur d'envoi.";
      }
    }

    // Garde « status = pending » : une validation simultanée ne traite pas deux fois la même ligne.
    await supabaseAdmin
      .from("Notification")
      .update({ status, decidedAt: now, decidedById: admin.id, sentCount, error: errorText })
      .eq("id", n.id)
      .eq("status", "pending");

    if (status === "sent") result.sent++;
    else if (status === "no_device") result.noDevice++;
    else if (status === "failed") result.failed++;
    else result.cancelled++;
  }

  revalidatePath("/admin/notifications");
  revalidatePath("/");
  return result;
}
