import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/current-user";
import { parseMatchesWorkbook, importMatches } from "@/lib/import-matches";
import { backfillMissingCoordinates } from "@/lib/geocoding-backfill";
import { runDesignationControls } from "@/lib/controls";
import Link from "next/link";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { SubmitButton } from "@/components/submit-button";
import { ImportFileInput } from "@/components/import-file-input";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function submit(formData: FormData) {
  "use server";
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") {
    redirect("/matchs");
  }

  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) {
    redirect(`/admin/import?error=${encodeURIComponent("Aucun fichier sélectionné.")}`);
  }

  let params: URLSearchParams;
  try {
    const buffer = await file.arrayBuffer();
    const rows = await parseMatchesWorkbook(buffer);
    const summary = await importMatches(rows);
    params = new URLSearchParams({
      created: String(summary.created),
      updated: String(summary.updated),
      levels: summary.competitionLevelsCreated.join(", "),
      errors: summary.errors.join(" | "),
    });
    // Nouveaux gymnases : géocodés tout de suite, sinon distances et temps de
    // trajet sont estimés au pire cas et bloquent des désignations. Un échec
    // (clé absente, quota) ne fait pas échouer l'import : le bouton reste là.
    // Un import peut changer la date, l'heure ou les équipes d'un match déjà
    // désigné : on revérifie les désignations à venir (60 jours) avec les règles.
    if (summary.updated > 0) {
      try {
        const from = new Date();
        from.setUTCHours(0, 0, 0, 0);
        const to = new Date(from);
        to.setUTCDate(from.getUTCDate() + 60);
        const { issues } = await runDesignationControls(from, to);
        params.set("controlIssues", String(issues.length));
      } catch (err) {
        console.error("[import] contrôles :", err instanceof Error ? err.message : err);
      }
    }
    if (process.env.GOOGLE_MAPS_API_KEY) {
      try {
        const geo = await backfillMissingCoordinates();
        params.set("autoGeoMatches", String(geo.matchesGeocoded));
        if (geo.venuesFailed.length > 0) params.set("autoGeoFailed", String(geo.venuesFailed.length));
      } catch (err) {
        console.error("[import] géocodage automatique :", err instanceof Error ? err.message : err);
        params.set("autoGeoError", "1");
      }
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    redirect(`/admin/import?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/matchs");
  redirect(`/admin/import?${params.toString()}`);
}

async function geocode() {
  "use server";
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") {
    redirect("/matchs");
  }

  let params: URLSearchParams;
  try {
    const summary = await backfillMissingCoordinates();
    // Compteurs + quelques lieux seulement : la liste complète dépassait la
    // taille max d'URL (URI_TOO_LONG), et les adresses d'arbitres (données
    // personnelles) n'ont rien à faire dans une URL.
    const MAX_VENUES_SHOWN = 10;
    const venues = summary.venuesFailed.slice(0, MAX_VENUES_SHOWN).join(" | ");
    const more = summary.venuesFailed.length - MAX_VENUES_SHOWN;
    params = new URLSearchParams({
      geoReferees: String(summary.refereesGeocoded),
      geoMatches: String(summary.matchesGeocoded),
      geoRefFailed: String(summary.refereesFailed),
      geoVenuesFailed: more > 0 ? `${venues} | … et ${more} autre(s)` : venues,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    redirect(`/admin/import?error=${encodeURIComponent(message)}`);
  }

  revalidatePath("/matchs");
  revalidatePath("/arbitres");
  redirect(`/admin/import?${params.toString()}`);
}

export default async function ImportMatchsPage({
  searchParams,
}: {
  searchParams: Promise<{
    created?: string;
    updated?: string;
    levels?: string;
    errors?: string;
    error?: string;
    geoReferees?: string;
    geoMatches?: string;
    geoRefFailed?: string;
    geoVenuesFailed?: string;
    autoGeoMatches?: string;
    autoGeoFailed?: string;
    autoGeoError?: string;
    controlIssues?: string;
  }>;
}) {
  const user = await getCurrentUser();
  if (user?.role !== "ADMIN") {
    redirect("/matchs");
  }

  const params = await searchParams;

  const [{ count: refereesToGeocode }, { count: matchesToGeocode }] = await Promise.all([
    supabaseAdmin.from("Referee").select("id", { count: "exact", head: true }).is("lat", null).not("address", "is", null),
    supabaseAdmin.from("Match").select("id", { count: "exact", head: true }).is("lat", null),
  ]);
  const toGeocode = (refereesToGeocode ?? 0) + (matchesToGeocode ?? 0);
  const mapsKeyMissing = !process.env.GOOGLE_MAPS_API_KEY;
  const importErrors = params.errors ? params.errors.split(" | ").filter(Boolean) : [];
  const hasImportResult = (params.created !== undefined || params.updated !== undefined) && !params.error;
  const hasGeoResult = (params.geoReferees !== undefined || params.geoMatches !== undefined) && !params.error;

  const columns: { name: string; aliases: string; format: string; required: boolean }[] = [
    { name: "Équipe domicile", aliases: "Equipe 1", format: "Nom de l’équipe", required: true },
    { name: "Équipe extérieur", aliases: "Equipe 2", format: "Nom de l’équipe", required: true },
    { name: "Date", aliases: "", format: "AAAA-MM-JJ ou JJ/MM/AAAA", required: true },
    { name: "Heure", aliases: "", format: "HH:MM", required: true },
    { name: "Lieu", aliases: "Salle", format: "Gymnase", required: true },
    { name: "Niveau", aliases: "Code", format: "Division (ex. PRM, RMU18-P2)", required: true },
    { name: "Nb arbitres", aliases: "", format: "Nombre (2 par défaut)", required: false },
  ];

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Import des matchs</h1>
        <p className="text-sm text-[var(--muted)]">
          Chargez l&apos;export Excel de FFBB Compet (« Recherche désignation »). Un match déjà présent (même date, mêmes
          équipes, même niveau) est complété ou mis à jour plutôt que dupliqué : l&apos;import peut être rejoué sans risque.
        </p>
      </div>

      {params.error && (
        <div role="alert" className="rounded-lg bg-[var(--danger-bg)] text-[var(--danger)] text-sm px-3 py-2">
          {params.error}
        </div>
      )}

      <section className="card p-4 space-y-4">
        <h2 className="text-base font-semibold">1. Importer un fichier</h2>

        {hasImportResult && (
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Matchs créés", value: params.created ?? "0" },
                { label: "Mis à jour", value: params.updated ?? "0" },
                { label: "Lignes en erreur", value: String(importErrors.length) },
              ].map((k) => (
                <div key={k.label} className="rounded-xl bg-[var(--neutral-bg)] p-3">
                  <p className="text-[11px] text-[var(--muted)]">{k.label}</p>
                  <p className="text-lg font-semibold">{k.value}</p>
                </div>
              ))}
            </div>
            {params.levels && (
              <p className="text-sm text-[var(--muted)]">
                Niveaux de compétition créés automatiquement : <strong>{params.levels}</strong>. Pensez à régler leur niveau
                d&apos;arbitre minimum dans{" "}
                <Link href="/admin/divisions?onglet=niveaux" className="text-[var(--accent)] underline">
                  Divisions et groupes
                </Link>
                .
              </p>
            )}
            {importErrors.length > 0 && (
              <div className="rounded-lg bg-[var(--danger-bg)] text-[var(--danger)] text-sm px-3 py-2">
                <p className="font-medium mb-1">Lignes non importées :</p>
                <ul className="list-disc pl-5 space-y-0.5 text-xs">
                  {importErrors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
              </div>
            )}
            {params.autoGeoMatches && params.autoGeoMatches !== "0" && (
              <p className="text-sm text-[var(--success)]">
                {params.autoGeoMatches} match(s) localisé(s) automatiquement après l&apos;import.
              </p>
            )}
            {(params.autoGeoFailed || params.autoGeoError) && (
              <p className="text-sm text-[var(--warning)]">
                {params.autoGeoError
                  ? "Le géocodage automatique n'a pas pu se faire : lancez-le à l'étape 2."
                  : `${params.autoGeoFailed} gymnase(s) introuvable(s) : voir l'étape 2 ou corriger l'adresse du match.`}
              </p>
            )}
            {params.controlIssues && params.controlIssues !== "0" && (
              <Link
                href="/controles?jours=60"
                className="block rounded-lg bg-[var(--warning-bg)] text-[var(--warning)] text-sm px-3 py-2 hover:underline"
              >
                ⚠ {params.controlIssues} désignation(s) à revoir après cet import (horaire, équipe ou règle) →
              </Link>
            )}
            {params.controlIssues === "0" && (
              <p className="text-sm text-[var(--success)]">Désignations à venir revérifiées : aucune à revoir.</p>
            )}
            <Link href="/matchs" className="btn btn-secondary text-sm inline-block">
              Voir les matchs
            </Link>
          </div>
        )}

        <form action={submit} className="space-y-3">
          <ImportFileInput />
          <SubmitButton pendingLabel="Import en cours…">Importer</SubmitButton>
        </form>

        <details className="text-sm">
          <summary className="cursor-pointer text-[var(--accent)]">Colonnes attendues dans le fichier</summary>
          <div className="mt-2 table-shell overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Colonne</th>
                  <th className="px-3 py-2 text-left font-medium">Ou</th>
                  <th className="px-3 py-2 text-left font-medium">Format</th>
                  <th className="px-3 py-2 text-left font-medium">Obligatoire</th>
                </tr>
              </thead>
              <tbody>
                {columns.map((c) => (
                  <tr key={c.name}>
                    <td className="px-3 py-1.5 font-medium whitespace-nowrap">{c.name}</td>
                    <td className="px-3 py-1.5 text-[var(--muted)]">{c.aliases || "—"}</td>
                    <td className="px-3 py-1.5 text-[var(--muted)]">{c.format}</td>
                    <td className="px-3 py-1.5">{c.required ? "oui" : "non"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-xs text-[var(--muted)] mt-2">
            Les noms de colonnes ne tiennent pas compte des majuscules. Les niveaux de compétition inconnus sont créés
            automatiquement.
          </p>
        </details>
      </section>

      <section className="card p-4 space-y-4">
        <div>
          <h2 className="text-base font-semibold">2. Géocoder les adresses manquantes</h2>
          <p className="text-sm text-[var(--muted)]">
            Calcule les coordonnées des arbitres et des matchs dont l&apos;adresse est connue mais pas encore localisée.
            Elles servent au tri par proximité, à la rémunération estimée et au temps de trajet entre deux gymnases. À
            relancer si besoin : il est aussi lancé automatiquement après chaque import.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl bg-[var(--neutral-bg)] p-3">
            <p className="text-[11px] text-[var(--muted)]">Arbitres à localiser</p>
            <p className="text-lg font-semibold">{refereesToGeocode ?? 0}</p>
          </div>
          <div className="rounded-xl bg-[var(--neutral-bg)] p-3">
            <p className="text-[11px] text-[var(--muted)]">Matchs à localiser</p>
            <p className="text-lg font-semibold">{matchesToGeocode ?? 0}</p>
          </div>
        </div>

        {mapsKeyMissing && (
          <p className="rounded-lg bg-[var(--warning-bg)] text-[var(--warning)] text-sm px-3 py-2">
            La clé <code>GOOGLE_MAPS_API_KEY</code> n&apos;est pas configurée : le géocodage est indisponible.
          </p>
        )}

        {hasGeoResult && (
          <div className="rounded-lg bg-[var(--success-bg)] text-[var(--success)] text-sm px-3 py-2 space-y-1">
            <p>
              {params.geoReferees} arbitre(s) et {params.geoMatches} match(s) géocodé(s).
            </p>
            {params.geoRefFailed && params.geoRefFailed !== "0" && (
              <p className="text-[var(--danger)]">
                {params.geoRefFailed} arbitre(s) avec une adresse non géocodable (à corriger sur leur fiche).
              </p>
            )}
            {params.geoVenuesFailed && (
              <p className="text-[var(--danger)]">Lieux de match non géocodables : {params.geoVenuesFailed}</p>
            )}
          </div>
        )}

        <form action={geocode}>
          {toGeocode === 0 && !mapsKeyMissing ? (
            <p className="text-sm text-[var(--success)]">Tout est déjà localisé : rien à géocoder.</p>
          ) : (
            <SubmitButton className="btn btn-secondary" pendingLabel="Géocodage en cours…">
              Géocoder les adresses manquantes
            </SubmitButton>
          )}
        </form>
      </section>
    </div>
  );
}
