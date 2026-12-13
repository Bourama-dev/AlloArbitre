import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { designationMessage } from "@/lib/push";
import { NotificationQueue, type QueueItem } from "@/components/notification-queue";

export const dynamic = "force-dynamic";

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

const STATUS_LABELS: Record<string, string> = {
  sent: "Envoyée",
  no_device: "Pas d'appareil",
  failed: "Échec",
  cancelled: "Écartée",
};

export default async function NotificationsAdminPage() {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") redirect("/");

  const select =
    "id, status, createdAt, decidedAt, refereeId, referee:Referee(firstName, lastName), match:Match(id, date, homeTeam, awayTeam, venue, city, cancelled, competitionLevel:CompetitionLevel(label))";
  const [{ data: pending, error: pError }, { data: history, error: hError }, { data: subs, error: sError }] = await Promise.all([
    supabaseAdmin.from("Notification").select(select).eq("status", "pending").order("createdAt"),
    supabaseAdmin.from("Notification").select(select).neq("status", "pending").order("decidedAt", { ascending: false }).limit(30),
    supabaseAdmin.from("PushSubscription").select("refereeId"),
  ]);
  if (pError) throw pError;
  if (hError) throw hError;
  if (sError) throw sError;

  const devices = new Map<string, number>();
  for (const s of subs ?? []) devices.set(s.refereeId as string, (devices.get(s.refereeId as string) ?? 0) + 1);

  type Row = {
    id: string;
    status: string;
    createdAt: string;
    decidedAt: string | null;
    refereeId: string;
    referee: One<{ firstName: string; lastName: string }>;
    match: One<{
      id: string;
      date: string;
      homeTeam: string;
      awayTeam: string;
      venue: string | null;
      city: string | null;
      cancelled: boolean;
      competitionLevel: One<{ label: string }>;
    }>;
  };
  const toItem = (r: Row): QueueItem | null => {
    const m = one(r.match);
    const ref = one(r.referee);
    if (!m || !ref) return null;
    const msg = designationMessage({ ...m, division: one(m.competitionLevel)?.label ?? null });
    return {
      id: r.id,
      refereeId: r.refereeId,
      refereeName: `${ref.firstName} ${ref.lastName}`,
      matchId: m.id,
      matchDate: m.date,
      body: msg.body,
      devices: devices.get(r.refereeId) ?? 0,
      cancelled: m.cancelled,
    };
  };
  const queue = ((pending ?? []) as unknown as Row[])
    .map(toItem)
    .filter((x): x is QueueItem => !!x)
    .sort((a, b) => a.matchDate.localeCompare(b.matchDate));
  const past = (history ?? []) as unknown as Row[];
  const equipped = devices.size;

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Notifications de désignation</h1>
        <p className="text-sm text-[var(--muted)]">
          Chaque nouvelle désignation prépare une notification pour l&apos;arbitre. Rien n&apos;est envoyé sans votre
          validation. Une désignation retirée avant l&apos;envoi annule sa notification. {equipped} arbitre
          {equipped > 1 ? "s ont" : " a"} activé les notifications sur au moins un appareil.
        </p>
      </div>

      <NotificationQueue items={queue} />

      <section className="space-y-2">
        <h2 className="text-sm font-bold">Dernières décisions</h2>
        {past.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Aucune notification traitée pour l&apos;instant.</p>
        ) : (
          <ul className="card divide-y divide-[var(--border)]">
            {past.map((r) => {
              const m = one(r.match);
              const ref = one(r.referee);
              return (
                <li key={r.id} className="px-3 py-2 text-sm flex flex-wrap items-center justify-between gap-2">
                  <span className="min-w-0">
                    <span className="font-medium">{ref ? `${ref.firstName} ${ref.lastName}` : "?"}</span>
                    {m && (
                      <Link href={`/matchs/${m.id}`} className="block text-xs text-[var(--muted)] hover:underline truncate">
                        {m.homeTeam} – {m.awayTeam}
                      </Link>
                    )}
                  </span>
                  <span
                    className={`badge text-xs ${
                      r.status === "sent"
                        ? "text-[var(--success)] bg-[var(--success-bg)]"
                        : r.status === "failed"
                          ? "text-[var(--danger)] bg-[var(--danger-bg)]"
                          : "text-[var(--muted)] bg-[var(--neutral-bg)]"
                    }`}
                  >
                    {STATUS_LABELS[r.status] ?? r.status}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
