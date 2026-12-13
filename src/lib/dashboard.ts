/**
 * Données du tableau de bord du répartiteur (page d'accueil du staff) :
 * matchs à venir, campagne de disponibilités en cours, arbitres disponibles
 * sans match, contrôles et comptes. Une seule fonction, appelée par la page.
 */
import { supabaseAdmin } from "@/lib/supabase/admin";
import { PERIOD_SELECT, mapPeriod, type AvailabilityPeriod } from "@/lib/availability";
import { runDesignationControls, type ControlIssue } from "@/lib/controls";

/** Horizon des matchs suivis sur le tableau de bord. */
export const DASHBOARD_DAYS = 14;

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

export type OpenMatchItem = {
  id: string;
  date: Date;
  division: string;
  homeTeam: string;
  awayTeam: string;
  venue: string | null;
  missing: number;
};

export type DashboardData = {
  from: Date;
  to: Date;
  matches: { total: number; complete: number; incomplete: number; missingPlaces: number; open: OpenMatchItem[] };
  campaign: {
    period: AvailabilityPeriod;
    responded: number;
    activeReferees: number;
    /** Arbitres qui ont coché au moins un créneau mais n'ont aucun match sur la période de la campagne. */
    availableWithoutMatch: { id: string; name: string }[];
  } | null;
  controls: { issues: ControlIssue[]; doubles: number };
  accounts: { activeReferees: number; activated: number; pendingStaff: number };
  /** Notifications de désignation en attente de validation par un admin. */
  pendingNotifications: number;
};

export async function loadDashboard(): Promise<DashboardData> {
  // Dates de match stockées à l'heure du gymnase (lues en UTC) : on part du début du jour.
  const from = new Date();
  from.setUTCHours(0, 0, 0, 0);
  const to = new Date(from);
  to.setUTCDate(from.getUTCDate() + DASHBOARD_DAYS);
  const today = from.toISOString().slice(0, 10);

  const [
    { data: matchRows, error: matchError },
    { data: periodRows, error: periodError },
    { data: referees, error: refError },
    { data: accounts, error: accError },
    { count: pendingStaff, error: pendingError },
    controls,
    { count: pendingNotifications, error: notifError },
  ] = await Promise.all([
    supabaseAdmin
      .from("Match")
      .select("id, date, homeTeam, awayTeam, venue, refereesRequired, competitionLevel:CompetitionLevel(label), designations:Designation(id)")
      .eq("cancelled", false)
      .gte("date", from.toISOString())
      .lt("date", to.toISOString())
      .order("date"),
    supabaseAdmin.from("AvailabilityPeriod").select(PERIOD_SELECT).gte("endDate", today).order("startDate").limit(1),
    supabaseAdmin.from("Referee").select("id, firstName, lastName").eq("active", true),
    supabaseAdmin.from("Profile").select("refereeId").eq("role", "ARBITRE"),
    supabaseAdmin.from("Profile").select("id", { count: "exact", head: true }).neq("role", "ARBITRE").eq("approved", false),
    runDesignationControls(from, to),
    supabaseAdmin.from("Notification").select("id", { count: "exact", head: true }).eq("status", "pending"),
  ]);
  if (notifError) throw notifError;
  if (matchError) throw matchError;
  if (periodError) throw periodError;
  if (refError) throw refError;
  if (accError) throw accError;
  if (pendingError) throw pendingError;

  // Matchs de la période.
  let complete = 0;
  let missingPlaces = 0;
  const open: OpenMatchItem[] = [];
  for (const m of matchRows ?? []) {
    const missing = (m.refereesRequired as number) - ((m.designations as unknown[] | null)?.length ?? 0);
    if (missing <= 0) {
      complete++;
      continue;
    }
    missingPlaces += missing;
    open.push({
      id: m.id as string,
      date: new Date(m.date as string),
      division: one(m.competitionLevel as One<{ label: string }>)?.label ?? "",
      homeTeam: m.homeTeam as string,
      awayTeam: m.awayTeam as string,
      venue: (m.venue as string | null) ?? null,
      missing,
    });
  }

  const activeReferees = referees ?? [];
  const activeIds = new Set(activeReferees.map((r) => r.id as string));
  const activated = new Set(
    (accounts ?? []).map((a) => a.refereeId as string | null).filter((id): id is string => !!id && activeIds.has(id))
  ).size;

  // Campagne de disponibilités en cours ou à venir.
  let campaign: DashboardData["campaign"] = null;
  const periodRow = (periodRows ?? [])[0];
  if (periodRow) {
    const period = mapPeriod(periodRow as Record<string, unknown>);
    const [{ data: responses, error: rError }, { data: slots, error: sError }, { data: busy, error: bError }] =
      await Promise.all([
        supabaseAdmin.from("AvailabilityResponse").select("refereeId").eq("periodId", period.id),
        supabaseAdmin.from("AvailabilitySlot").select("refereeId").eq("periodId", period.id),
        supabaseAdmin
          .from("Designation")
          .select("refereeId, match:Match!inner(date, cancelled)")
          .eq("match.cancelled", false)
          .gte("match.date", `${period.startDate}T00:00:00`)
          .lte("match.date", `${period.endDate}T23:59:59`),
      ]);
    if (rError) throw rError;
    if (sError) throw sError;
    if (bError) throw bError;

    const responded = new Set((responses ?? []).map((r) => r.refereeId as string).filter((id) => activeIds.has(id)));
    const withSlot = new Set((slots ?? []).map((s) => s.refereeId as string));
    const designated = new Set((busy ?? []).map((d) => d.refereeId as string));
    const availableWithoutMatch = activeReferees
      .filter((r) => withSlot.has(r.id as string) && !designated.has(r.id as string))
      .map((r) => ({ id: r.id as string, name: `${r.lastName} ${r.firstName}` }))
      .sort((a, b) => a.name.localeCompare(b.name));

    campaign = { period, responded: responded.size, activeReferees: activeReferees.length, availableWithoutMatch };
  }

  return {
    from,
    to,
    matches: { total: (matchRows ?? []).length, complete, incomplete: open.length, missingPlaces, open },
    campaign,
    controls: { issues: controls.issues, doubles: controls.doubles.length },
    accounts: { activeReferees: activeReferees.length, activated, pendingStaff: pendingStaff ?? 0 },
    pendingNotifications: pendingNotifications ?? 0,
  };
}
