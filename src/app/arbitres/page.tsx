import Link from "next/link";
import { CollapsibleFilters } from "@/components/collapsible-filters";
import { listRefereesWithLoad, listRefereeLevels, listZones } from "@/lib/referees";
import type { RefereeAvailabilityFilter, RefereeSort, RefereeStatusFilter } from "@/lib/referees";

export const dynamic = "force-dynamic";

function todayIso() {
  return new Date().toISOString().slice(0, 10);
}

export default async function RefereesPage({
  searchParams,
}: {
  searchParams: Promise<{
    level?: string;
    zone?: string;
    search?: string;
    status?: string;
    sort?: string;
    date?: string;
    availability?: string;
    fiche?: string;
  }>;
}) {
  const params = await searchParams;
  const levelId = params.level || undefined;
  const zone = params.zone || undefined;
  const search = params.search || undefined;
  const status = (params.status as RefereeStatusFilter | undefined) ?? "actifs";
  const sort = (params.sort as RefereeSort | undefined) ?? "nom";
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : todayIso();
  const availability = (params.availability as RefereeAvailabilityFilter | undefined) ?? "toutes";

  const incompleteOnly = params.fiche === "a-completer";
  const [allReferees, levels, zones] = await Promise.all([
    listRefereesWithLoad({ levelId, zone, search, status, sort, date, availability }),
    listRefereeLevels(),
    listZones(),
  ]);
  const incompleteCount = allReferees.filter((r) => r.active && r.missingInfo.length > 0).length;
  const referees = incompleteOnly ? allReferees.filter((r) => r.active && r.missingInfo.length > 0) : allReferees;
  const toggleQuery = new URLSearchParams(
    Object.entries({ ...params, fiche: incompleteOnly ? "" : "a-completer" }).filter(([, v]) => !!v) as [string, string][]
  ).toString();

  const activeFilters = [
    search,
    levelId,
    zone,
    status !== "actifs" ? status : "",
    params.date,
    availability !== "toutes" ? availability : "",
    params.sort,
  ].filter(Boolean).length;

  return (
    <div className="space-y-3 lg:space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Arbitres</h1>
          <p className="text-xs text-[var(--muted)]">
            {referees.length} arbitre{referees.length > 1 ? "s" : ""}
            {incompleteCount > 0 && (
              <>
                {" · "}
                <Link href={`/arbitres${toggleQuery ? `?${toggleQuery}` : ""}`} className="text-[var(--warning)] font-semibold hover:underline">
                  {incompleteOnly ? "Afficher toutes les fiches" : `${incompleteCount} fiche${incompleteCount > 1 ? "s" : ""} à compléter`}
                </Link>
              </>
            )}
          </p>
        </div>
        <Link href="/arbitres/nouveau" className="btn btn-primary text-sm hidden lg:inline-flex">
          + Nouvel arbitre
        </Link>
      </div>

      <CollapsibleFilters activeCount={activeFilters}>
      <form className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 items-end card p-4">
        <div className="col-span-2 sm:col-span-1">
          <label className="field-label">Nom</label>
          <input
            type="text"
            name="search"
            defaultValue={search ?? ""}
            placeholder="Prénom ou nom"
            className="input w-full"
          />
        </div>
        <div>
          <label className="field-label">Niveau</label>
          <select
            name="level"
            defaultValue={levelId ?? ""}
            className="input w-full"
          >
            <option value="">Tous les niveaux</option>
            {levels.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Club</label>
          <select
            name="zone"
            defaultValue={zone ?? ""}
            className="input w-full"
          >
            <option value="">Tous les clubs</option>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Statut</label>
          <select name="status" defaultValue={status} className="input w-full">
            <option value="actifs">Actifs</option>
            <option value="inactifs">Inactifs</option>
            <option value="toutes">Tous</option>
          </select>
        </div>
        <div>
          <label className="field-label">Date</label>
          <input type="date" name="date" defaultValue={date} className="input w-full" />
        </div>
        <div>
          <label className="field-label">Disponibilité</label>
          <select name="availability" defaultValue={availability} className="input w-full">
            <option value="toutes">Peu importe</option>
            <option value="disponibles">Disponibles ce jour</option>
            <option value="indisponibles">Indisponibles ce jour</option>
          </select>
        </div>
        <div>
          <label className="field-label">Trier par</label>
          <select name="sort" defaultValue={sort} className="input w-full">
            <option value="nom">Nom</option>
            <option value="niveau">Niveau</option>
            <option value="club">Club</option>
            <option value="charge_asc">Charge (croissant)</option>
            <option value="charge_desc">Charge (décroissant)</option>
          </select>
        </div>
        <button type="submit" className="btn btn-primary w-full sm:w-auto">
          Filtrer
        </button>
      </form>
      </CollapsibleFilters>

      <div className="table-shell table-cards overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr>
              <th className="px-3 py-2 font-medium">Nom</th>
              <th className="px-3 py-2 font-medium">Niveau</th>
              <th className="px-3 py-2 font-medium">Club</th>
              <th className="px-3 py-2 font-medium">Contact</th>
              <th className="px-3 py-2 font-medium">Charge actuelle</th>
              <th className="px-3 py-2 font-medium">Disponibilité</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {referees.map((r) => (
              <tr key={r.id}>
                <td className="px-3 py-2 whitespace-nowrap tc-team">
                  {r.firstName} {r.lastName}
                  {r.active && r.missingInfo.length > 0 && (
                    <span
                      className="badge ml-2 text-[var(--warning)] bg-[var(--warning-bg)]"
                      title={`Manque : ${r.missingInfo.join(", ")}`}
                    >
                      À compléter
                    </span>
                  )}
                  {incompleteOnly && r.missingInfo.length > 0 && (
                    <span className="block text-xs font-normal text-[var(--warning)] whitespace-normal">
                      Manque : {r.missingInfo.join(", ")}
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 whitespace-nowrap" data-label="Niveau">{r.level.label}</td>
                <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="Club">
                  {r.zone ?? "-"}
                </td>
                <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="Contact">
                  {r.phone ?? r.email ?? "-"}
                </td>
                <td className="px-3 py-2 whitespace-nowrap" data-label="Charge actuelle">
                  {r.currentLoad} désignation{r.currentLoad > 1 ? "s" : ""}
                </td>
                <td className="px-3 py-2 whitespace-nowrap" data-label="Disponibilité">
                  {r.availableOnDate === null ? (
                    "-"
                  ) : r.availableOnDate ? (
                    <span className="badge text-[var(--success)] bg-[var(--success-bg)]">
                      Disponible
                    </span>
                  ) : (
                    <span className="badge text-[var(--danger)] bg-[var(--danger-bg)]">
                      Indisponible
                    </span>
                  )}
                </td>
                <td className="px-3 py-2 text-right whitespace-nowrap tc-actions">
                  <Link
                    href={`/arbitres/${r.id}`}
                    className="text-[var(--accent)] hover:underline font-semibold"
                  >
                    Voir la fiche →
                  </Link>
                </td>
              </tr>
            ))}
            {referees.length === 0 && (
              <tr>
                <td colSpan={7} className="px-3 py-8 text-center text-[var(--muted)]">
                  Aucun arbitre ne correspond à ces filtres.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <Link href="/arbitres/nouveau" className="fab" aria-label="Nouvel arbitre">
        <span className="text-xl leading-none">＋</span> Arbitre
      </Link>
    </div>
  );
}
