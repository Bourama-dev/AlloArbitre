import Link from "next/link";
import { InstallAppButton } from "@/components/install-app-button";
import { DASHBOARD_DAYS, type DashboardData } from "@/lib/dashboard";
import { formatDateTimeFr, isDeadlinePassed } from "@/lib/dates";
import { formatDeadlineFr } from "@/lib/availability";

const TEAM_NUMBER = /\s*\(\d+\)\s*$/;
const MAX_LISTED = 8;

function Kpi({ label, value, hint, tone, href }: { label: string; value: string | number; hint?: string; tone?: "danger" | "warning" | "success"; href?: string }) {
  const color = tone ? `text-[var(--${tone})]` : "";
  const body = (
    <>
      <p className="text-[11px] text-[var(--muted)]">{label}</p>
      <p className={`text-2xl font-bold leading-tight ${color}`}>{value}</p>
      {hint && <p className="text-[11px] text-[var(--muted)] mt-0.5">{hint}</p>}
    </>
  );
  return href ? (
    <Link href={href} className="card p-3 block hover:shadow-md transition-shadow">
      {body}
    </Link>
  ) : (
    <div className="card p-3">{body}</div>
  );
}

/** Tableau de bord du répartiteur (page d'accueil du staff). */
export function DashboardView({ firstName, isAdmin, data: d }: { firstName: string; isAdmin: boolean; data: DashboardData }) {
  const { matches, campaign, controls, accounts } = d;
  const responseRate = campaign && campaign.activeReferees > 0 ? Math.round((campaign.responded / campaign.activeReferees) * 100) : 0;
  const deadlinePassed = campaign ? isDeadlinePassed(campaign.period.deadline) : false;

  return (
    <div className="space-y-5 lg:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Bonjour {firstName}</h1>
          <p className="text-sm text-[var(--muted)]">Vue d&apos;ensemble des {DASHBOARD_DAYS} prochains jours.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/matchs" className="btn btn-primary text-sm">
            Désigner
          </Link>
          <Link href="/communication" className="btn btn-secondary text-sm">
            Messages
          </Link>
          {isAdmin && (
            <Link href="/admin/import" className="btn btn-secondary text-sm">
              Importer
            </Link>
          )}
        </div>
      </div>

      <InstallAppButton />

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        <Kpi label="Matchs à venir" value={matches.total} hint={`${matches.complete} complet${matches.complete > 1 ? "s" : ""}`} href="/matchs" />
        <Kpi
          label="Arbitres manquants"
          value={matches.missingPlaces}
          hint={`sur ${matches.incomplete} match${matches.incomplete > 1 ? "s" : ""}`}
          tone={matches.missingPlaces > 0 ? "danger" : "success"}
          href="/matchs"
        />
        <Kpi
          label="Alertes de contrôle"
          value={controls.issues.length}
          hint={controls.doubles > 0 ? `${controls.doubles} doublé${controls.doubles > 1 ? "s" : ""} possible${controls.doubles > 1 ? "s" : ""}` : undefined}
          tone={controls.issues.length > 0 ? "warning" : "success"}
          href="/controles"
        />
        <Kpi
          label="Comptes arbitres activés"
          value={`${accounts.activated}/${accounts.activeReferees}`}
          hint={`${accounts.activeReferees - accounts.activated} à relancer`}
          href="/communication"
        />
      </div>

      {isAdmin && d.pendingNotifications > 0 && (
        <Link
          href="/admin/notifications"
          className="block rounded-xl p-3 text-sm bg-[var(--brand-tint)] text-[var(--brand)] font-semibold hover:underline"
        >
          🔔 {d.pendingNotifications} notification{d.pendingNotifications > 1 ? "s" : ""} de désignation à valider →
        </Link>
      )}

      {isAdmin && accounts.pendingStaff > 0 && (
        <Link
          href="/admin/utilisateurs"
          className="block rounded-xl p-3 text-sm bg-[var(--warning-bg)] text-[var(--warning)] hover:underline"
        >
          {accounts.pendingStaff} compte{accounts.pendingStaff > 1 ? "s" : ""} staff en attente de validation →
        </Link>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section className="card p-4 space-y-3 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold">Matchs à compléter</h2>
            {matches.incomplete > 0 && (
              <Link href="/matchs" className="text-xs text-[var(--accent)] hover:underline">
                Désignation automatique →
              </Link>
            )}
          </div>
          {matches.open.length === 0 ? (
            <p className="text-sm text-[var(--success)]">Tous les matchs des {DASHBOARD_DAYS} prochains jours ont leurs arbitres.</p>
          ) : (
            <ul className="divide-y divide-[var(--border)] -mx-1">
              {matches.open.slice(0, MAX_LISTED).map((m) => (
                <li key={m.id}>
                  <Link href={`/matchs/${m.id}`} className="flex items-start justify-between gap-3 px-1 py-2 hover:bg-[var(--neutral-bg)] rounded-lg">
                    <span className="min-w-0">
                      <span className="block text-xs text-[var(--muted)]">
                        {formatDateTimeFr(m.date)} · {m.division}
                      </span>
                      <span className="block text-sm font-medium line-clamp-2">
                        {m.homeTeam.replace(TEAM_NUMBER, "")} – {m.awayTeam.replace(TEAM_NUMBER, "")}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-[var(--danger)] bg-[var(--danger-bg)] rounded-full px-2 py-0.5">
                      {m.missing} manquant{m.missing > 1 ? "s" : ""}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {matches.open.length > MAX_LISTED && (
            <Link href="/matchs" className="text-xs text-[var(--accent)] hover:underline">
              Voir les {matches.open.length - MAX_LISTED} autres
            </Link>
          )}
        </section>

        <section className="card p-4 space-y-3 min-w-0">
          <h2 className="text-sm font-bold">Disponibilités</h2>
          {!campaign ? (
            <p className="text-sm text-[var(--muted)]">
              Aucune campagne en cours.{" "}
              <Link href="/disponibilites" className="text-[var(--accent)] underline">
                Lancer une campagne
              </Link>
            </p>
          ) : (
            <>
              <div>
                <Link href={`/disponibilites/${campaign.period.id}`} className="font-semibold hover:underline">
                  {campaign.period.label}
                </Link>
                <p className={`text-xs ${deadlinePassed ? "text-[var(--muted)]" : "text-[var(--warning)]"}`}>
                  {deadlinePassed ? "Saisie close depuis le " : "Réponses attendues avant le "}
                  {formatDeadlineFr(campaign.period.deadline)}
                </p>
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span>
                    {campaign.responded} réponse{campaign.responded > 1 ? "s" : ""} sur {campaign.activeReferees}
                  </span>
                  <span className="font-semibold">{responseRate} %</span>
                </div>
                <div className="h-2 rounded-full bg-[var(--neutral-bg)] overflow-hidden" role="progressbar" aria-valuenow={responseRate} aria-valuemin={0} aria-valuemax={100}>
                  <div className="h-full bg-[var(--brand)]" style={{ width: `${responseRate}%` }} />
                </div>
              </div>
              <div>
                <p className="text-xs font-semibold mb-1">
                  Disponibles sans match ({campaign.availableWithoutMatch.length})
                </p>
                {campaign.availableWithoutMatch.length === 0 ? (
                  <p className="text-xs text-[var(--success)]">Chaque arbitre disponible a au moins un match.</p>
                ) : (
                  <div className="flex flex-wrap gap-1">
                    {campaign.availableWithoutMatch.slice(0, 20).map((r) => (
                      <Link key={r.id} href={`/arbitres/${r.id}`} className="chip-btn text-xs">
                        {r.name}
                      </Link>
                    ))}
                    {campaign.availableWithoutMatch.length > 20 && (
                      <span className="text-xs text-[var(--muted)] self-center">
                        et {campaign.availableWithoutMatch.length - 20} autre(s)
                      </span>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      <section className="card p-4 space-y-3 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-bold">Alertes sur les désignations</h2>
          <Link href="/controles" className="text-xs text-[var(--accent)] hover:underline">
            Tous les contrôles →
          </Link>
        </div>
        {controls.issues.length === 0 ? (
          <p className="text-sm text-[var(--success)]">Aucune désignation à revoir sur les {DASHBOARD_DAYS} prochains jours.</p>
        ) : (
          <ul className="space-y-2">
            {controls.issues.slice(0, 5).map((i) => (
              <li key={`${i.matchId}-${i.refereeId}`} className="text-sm">
                <Link href={`/matchs/${i.matchId}`} className="font-medium hover:underline">
                  {i.refereeName}
                </Link>
                <span className="text-xs text-[var(--muted)]">
                  {" "}
                  · {formatDateTimeFr(i.matchDate)} · {i.division}
                </span>
                <p className="text-xs text-[var(--warning)]">{i.problems.join(" · ")}</p>
              </li>
            ))}
            {controls.issues.length > 5 && (
              <li className="text-xs text-[var(--muted)]">et {controls.issues.length - 5} autre(s) alerte(s)</li>
            )}
          </ul>
        )}
      </section>
    </div>
  );
}
