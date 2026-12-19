import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

type One<T> = T | T[] | null;
const one = <T,>(v: One<T>): T | null => (Array.isArray(v) ? (v[0] ?? null) : v);

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Désignations d'une période au format JSON, à déposer dans l'extension Chrome
 * qui les saisit dans FBI. Seuls les matchs non annulés avec au moins un
 * arbitre désigné sont exportés. Dates et heures : celles du gymnase.
 */
export async function GET(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Non autorisé." }, { status: 401 });

  const url = new URL(request.url);
  const du = url.searchParams.get("du") ?? "";
  const au = url.searchParams.get("au") ?? "";
  if (!DAY.test(du) || !DAY.test(au) || du > au) {
    return NextResponse.json({ error: "Période invalide (du=AAAA-MM-JJ&au=AAAA-MM-JJ)." }, { status: 400 });
  }
  const end = new Date(`${au}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 1);

  const { data, error } = await supabaseAdmin
    .from("Match")
    .select(
      `id, fbiIdRencontre, date, homeTeam, awayTeam, poule, venue, city, refereesRequired,
       competitionLevel:CompetitionLevel(label),
       designations:Designation(position, referee:Referee(firstName, lastName, licenseNumber, nationalNumber))`
    )
    .eq("cancelled", false)
    .gte("date", `${du}T00:00:00`)
    .lt("date", end.toISOString().slice(0, 19))
    .order("date");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  type Row = {
    id: string;
    fbiIdRencontre: string | null;
    date: string;
    homeTeam: string;
    awayTeam: string;
    poule: string | null;
    venue: string | null;
    city: string | null;
    refereesRequired: number;
    competitionLevel: One<{ label: string }>;
    designations: { position: number; referee: One<{ firstName: string; lastName: string; licenseNumber: string | null; nationalNumber: string | null }> }[];
  };

  const rencontres = ((data ?? []) as unknown as Row[])
    .filter((m) => m.designations.length > 0)
    .map((m) => ({
      idAlloArbitre: m.id,
      fbiIdRencontre: m.fbiIdRencontre,
      division: one(m.competitionLevel)?.label ?? null,
      poule: m.poule,
      date: m.date.slice(0, 10),
      heure: m.date.slice(11, 16),
      equipe1: m.homeTeam,
      equipe2: m.awayTeam,
      salle: m.venue,
      ville: m.city,
      arbitresRequis: m.refereesRequired,
      arbitres: m.designations
        .slice()
        .sort((a, b) => a.position - b.position)
        .map((d) => {
          const r = one(d.referee);
          return {
            position: d.position,
            nom: r?.lastName ?? null,
            prenom: r?.firstName ?? null,
            licence: r?.licenseNumber ?? null,
            numeroNational: r?.nationalNumber ?? null,
          };
        }),
    }));

  const body = {
    format: "alloarbitre-designations-fbi",
    version: 1,
    genereLe: new Date().toISOString(),
    periode: { du, au },
    nombreRencontres: rencontres.length,
    rencontres,
  };
  return new NextResponse(JSON.stringify(body, null, 2), {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": `attachment; filename="designations-fbi-${du}-au-${au}.json"`,
      "cache-control": "no-store",
    },
  });
}
