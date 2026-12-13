"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { decideNotifications, type NotificationDecision } from "@/lib/actions/push-actions";

export type QueueItem = {
  id: string;
  refereeId: string;
  refereeName: string;
  matchId: string;
  matchDate: string;
  body: string;
  devices: number;
  cancelled: boolean;
};

/** File d'attente des notifications : l'admin coche puis envoie ou écarte. */
export function NotificationQueue({ items }: { items: QueueItem[] }) {
  const router = useRouter();
  const [selected, setSelected] = useState<Set<string>>(() => new Set(items.filter((i) => i.devices > 0 && !i.cancelled).map((i) => i.id)));
  const [result, setResult] = useState<NotificationDecision | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function decide(action: "send" | "dismiss") {
    const ids = [...selected];
    if (ids.length === 0) return;
    const label = action === "send" ? `Envoyer ${ids.length} notification(s) ?` : `Écarter ${ids.length} notification(s) sans les envoyer ?`;
    if (!window.confirm(label)) return;
    setError(null);
    start(async () => {
      try {
        setResult(await decideNotifications(ids, action));
        setSelected(new Set());
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Action impossible.");
      }
    });
  }

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-bold">À valider ({items.length})</h2>
        {items.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <button type="button" className="chip-btn text-xs" onClick={() => setSelected(new Set(items.map((i) => i.id)))}>
              Tout cocher
            </button>
            <button type="button" className="chip-btn text-xs" onClick={() => setSelected(new Set())}>
              Tout décocher
            </button>
          </div>
        )}
      </div>

      {result && (
        <p role="status" className="text-sm rounded-lg bg-[var(--success-bg)] text-[var(--success)] px-3 py-2">
          {result.sent} envoyée(s)
          {result.noDevice > 0 && ` · ${result.noDevice} sans appareil (arbitre sans notifications activées)`}
          {result.failed > 0 && ` · ${result.failed} en échec`}
          {result.cancelled > 0 && ` · ${result.cancelled} écartée(s)`}
        </p>
      )}
      {error && <p className="text-sm text-[var(--danger)]">{error}</p>}

      {items.length === 0 ? (
        <p className="text-sm text-[var(--success)]">Aucune notification en attente.</p>
      ) : (
        <>
          <ul className="card divide-y divide-[var(--border)]">
            {items.map((i) => (
              <li key={i.id} className="p-3 flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={selected.has(i.id)}
                  onChange={() => toggle(i.id)}
                  className="mt-1 h-4 w-4"
                  aria-label={`Sélectionner la notification de ${i.refereeName}`}
                />
                <div className="min-w-0 flex-1 text-sm">
                  <p className="font-medium">
                    {i.refereeName}
                    {i.devices === 0 ? (
                      <span className="badge ml-2 text-xs text-[var(--muted)] bg-[var(--neutral-bg)]">notifications non activées</span>
                    ) : (
                      <span className="badge ml-2 text-xs text-[var(--success)] bg-[var(--success-bg)]">
                        {i.devices} appareil{i.devices > 1 ? "s" : ""}
                      </span>
                    )}
                    {i.cancelled && <span className="badge ml-2 text-xs text-[var(--danger)] bg-[var(--danger-bg)]">match annulé</span>}
                  </p>
                  <p className="text-xs text-[var(--muted)] whitespace-pre-line">{i.body}</p>
                  <Link href={`/matchs/${i.matchId}`} className="text-xs text-[var(--accent)] hover:underline">
                    Voir le match
                  </Link>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => decide("send")} disabled={pending || selected.size === 0} className="btn btn-primary text-sm">
              {pending ? "Envoi…" : `Envoyer la sélection (${selected.size})`}
            </button>
            <button type="button" onClick={() => decide("dismiss")} disabled={pending || selected.size === 0} className="btn btn-secondary text-sm">
              Écarter la sélection
            </button>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Par défaut, seuls les arbitres qui ont activé les notifications sont cochés. Un arbitre sans appareil ne reçoit
            rien : sa notification est marquée « pas d&apos;appareil ».
          </p>
        </>
      )}
    </section>
  );
}
