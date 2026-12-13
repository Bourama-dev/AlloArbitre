import Link from "next/link";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/current-user";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { ConfirmSubmitButton } from "@/components/confirm-submit-button";
import { AlertToast } from "@/components/alert-toast";
import { TableSearch } from "@/components/table-search";

export const dynamic = "force-dynamic";

type Role = "ADMIN" | "REPARTITEUR" | "ARBITRE";
type ProfileRow = {
  id: string;
  email: string;
  name: string;
  role: Role;
  refereeId: string | null;
  createdAt: string;
  approved: boolean;
};
type RefereeRow = { id: string; firstName: string; lastName: string; licenseNumber: string | null; zone: string | null };


function formatWhen(iso: string | null | undefined): string {
  if (!iso) return "jamais";
  return new Date(iso).toLocaleString("fr-FR", {
    timeZone: "Europe/Paris",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function back(kind: "ok" | "error", msg: string): never {
  redirect(`/admin/utilisateurs?${kind}=${encodeURIComponent(msg)}`);
}

export default async function UsersAdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string; vue?: string }>;
}) {
  const currentUser = await getCurrentUser();
  if (currentUser?.role !== "ADMIN") redirect("/matchs");
  const { error, ok, vue } = await searchParams;

  const [{ data: profiles, error: profilesError }, { data: referees, error: refereesError }, authList] = await Promise.all([
    supabaseAdmin.from("Profile").select("id, email, name, role, refereeId, createdAt, approved").order("name"),
    supabaseAdmin
      .from("Referee")
      .select("id, firstName, lastName, licenseNumber, zone")
      .eq("active", true)
      .order("lastName"),
    supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 }),
  ]);
  if (profilesError) throw profilesError;
  if (refereesError) throw refereesError;
  const lastSignIn = new Map((authList.data?.users ?? []).map((u) => [u.id, u.last_sign_in_at ?? null]));

  const rows = (profiles ?? []) as ProfileRow[];
  const staff = rows.filter((p) => p.role !== "ARBITRE" && p.approved);
  const pendingAccounts = rows.filter((p) => p.role !== "ARBITRE" && !p.approved);
  const refereeAccounts = rows.filter((p) => p.role === "ARBITRE");
  const refereeById = new Map(((referees ?? []) as RefereeRow[]).map((r) => [r.id, r]));
  const activatedIds = new Set(refereeAccounts.map((p) => p.refereeId).filter(Boolean));
  const notActivated = ((referees ?? []) as RefereeRow[]).filter((r) => !activatedIds.has(r.id));
  const adminCount = staff.filter((p) => p.role === "ADMIN").length;

  /**
   * Rôle d'un compte : ARBITRE (espace arbitre seulement), REPARTITEUR ou
   * ADMIN. Un compte arbitre peut être promu au staff (il garde l'accès à son
   * espace arbitre via sa fiche) ; un compte du staff rattaché à une fiche
   * peut redevenir simple arbitre. Le rôle est aussi posé dans app_metadata,
   * qui fait foi côté serveur (proxy, getCurrentUser).
   */
  async function changeRole(formData: FormData) {
    "use server";
    const admin = await getCurrentUser();
    if (admin?.role !== "ADMIN") return;
    const id = String(formData.get("id"));
    const role = String(formData.get("role")) as Role;
    if (!["ARBITRE", "REPARTITEUR", "ADMIN"].includes(role)) return;
    if (id === admin.id) back("error", "Vous ne pouvez pas modifier votre propre rôle.");

    const { data: target, error: targetError } = await supabaseAdmin
      .from("Profile")
      .select("role, refereeId, name")
      .eq("id", id)
      .maybeSingle();
    if (targetError) throw targetError;
    if (!target) back("error", "Compte introuvable.");
    if (role === "ARBITRE" && !target.refereeId) {
      back("error", "Ce compte n'est rattaché à aucune fiche arbitre : il ne peut pas devenir un compte arbitre.");
    }
    if (target.role === role) back("ok", "Rôle inchangé.");

    const { data: authUser, error: authError } = await supabaseAdmin.auth.admin.getUserById(id);
    if (authError || !authUser.user) back("error", "Compte de connexion introuvable.");
    const { error: metaError } = await supabaseAdmin.auth.admin.updateUserById(id, {
      app_metadata: {
        ...authUser.user.app_metadata,
        role,
        ...(target.refereeId ? { refereeId: target.refereeId } : {}),
        ...(role === "ARBITRE" ? {} : { mustChangePassword: false }),
      },
    });
    if (metaError) back("error", "Changement de rôle impossible : " + metaError.message);
    const { error } = await supabaseAdmin.from("Profile").update({ role, approved: true }).eq("id", id);
    if (error) throw error;
    revalidatePath("/admin/utilisateurs");
    back(
      "ok",
      role === "ARBITRE"
        ? `${target.name} est redevenu un compte arbitre (espace arbitre seulement).`
        : `${target.name} est maintenant ${role === "ADMIN" ? "administrateur" : "répartiteur"}.`
    );
  }

  async function approveUser(formData: FormData) {
    "use server";
    const admin = await getCurrentUser();
    if (admin?.role !== "ADMIN") return;
    const id = String(formData.get("id"));
    const { error } = await supabaseAdmin.from("Profile").update({ approved: true }).eq("id", id).neq("role", "ARBITRE");
    if (error) throw error;
    revalidatePath("/admin/utilisateurs");
    back("ok", "Compte validé : la personne peut se connecter.");
  }

  async function deleteUser(formData: FormData) {
    "use server";
    const admin = await getCurrentUser();
    if (admin?.role !== "ADMIN") return;
    const id = String(formData.get("id"));
    if (id === admin.id) back("error", "Vous ne pouvez pas supprimer votre propre compte.");

    const { error } = await supabaseAdmin.auth.admin.deleteUser(id);
    if (error) back("error", "Suppression impossible : ce compte a créé des désignations existantes.");
    revalidatePath("/admin/utilisateurs");
    back("ok", "Compte supprimé.");
  }

  return (
    <div className="space-y-8">
      {error && <AlertToast message={decodeURIComponent(error)} variant="error" />}
      {ok && <AlertToast message={decodeURIComponent(ok)} variant="success" />}

      {pendingAccounts.length > 0 && (
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Demandes de compte à valider ({pendingAccounts.length})</h2>
            <p className="text-sm text-[var(--muted)]">
              Ces personnes se sont inscrites via <code>/signup</code> et n&apos;ont accès à rien tant que vous ne les
              avez pas validées. Refuser supprime la demande.
            </p>
          </div>
          <ul className="card divide-y divide-[var(--border)]">
            {pendingAccounts.map((p) => (
              <li key={p.id} className="p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-medium text-sm">{p.name}</p>
                  <p className="text-xs text-[var(--muted)]">
                    {p.email} · demandé le {formatWhen(p.createdAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <form action={approveUser}>
                    <input type="hidden" name="id" value={p.id} />
                    <button type="submit" className="btn btn-primary text-xs">
                      Valider
                    </button>
                  </form>
                  <form action={deleteUser}>
                    <input type="hidden" name="id" value={p.id} />
                    <ConfirmSubmitButton
                      confirmMessage={`Refuser et supprimer la demande de ${p.name} ?`}
                      className="btn-danger text-xs"
                    >
                      Refuser
                    </ConfirmSubmitButton>
                  </form>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Comptes du staff</h1>
          <p className="text-sm text-[var(--muted)]">
            Répartiteurs et administrateurs. Un compte créé via <code>/signup</code> reste en attente jusqu&apos;à votre
            validation, puis est répartiteur. Vous pouvez aussi promouvoir un compte arbitre ci-dessous : il garde
            l&apos;accès à son espace arbitre.
          </p>
        </div>
        <div className="table-shell table-cards overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr>
                <th className="px-3 py-2 font-medium">Nom</th>
                <th className="px-3 py-2 font-medium">E-mail</th>
                <th className="px-3 py-2 font-medium">Dernière connexion</th>
                <th className="px-3 py-2 font-medium">Rôle</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {staff.map((p) => {
                const isMe = p.id === currentUser.id;
                return (
                  <tr key={p.id}>
                    <td className="tc-team px-3 py-2 whitespace-nowrap">
                      {p.name}
                      {isMe && <span className="text-xs text-[var(--muted)]"> (vous)</span>}
                      {p.refereeId && refereeById.get(p.refereeId) && (
                        <Link href={`/arbitres/${p.refereeId}`} className="block text-xs text-[var(--accent)] hover:underline">
                          aussi arbitre (fiche)
                        </Link>
                      )}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="E-mail">{p.email}</td>
                    <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="Dernière connexion">{formatWhen(lastSignIn.get(p.id))}</td>
                    <td className="px-3 py-2" data-label="Rôle">
                      {isMe ? (
                        <span className="text-sm">{p.role}</span>
                      ) : (
                        <form action={changeRole} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={p.id} />
                          <select name="role" defaultValue={p.role} className="input">
                            <option value="REPARTITEUR">Répartiteur</option>
                            <option value="ADMIN">Admin</option>
                            {p.refereeId && <option value="ARBITRE">Arbitre seulement</option>}
                          </select>
                          <button type="submit" className="btn btn-primary text-xs">
                            Enregistrer
                          </button>
                        </form>
                      )}
                    </td>
                    <td className="tc-actions px-3 py-2 text-right whitespace-nowrap">
                      {!isMe && (
                        <form action={deleteUser}>
                          <input type="hidden" name="id" value={p.id} />
                          <ConfirmSubmitButton
                            confirmMessage={`Supprimer définitivement le compte de ${p.name} ?`}
                            className="btn-danger text-xs"
                          >
                            Supprimer
                          </ConfirmSubmitButton>
                        </form>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="text-xs text-[var(--muted)]">
          {adminCount} administrateur(s). Vous ne pouvez ni modifier votre propre rôle ni supprimer votre compte.
        </p>
      </section>

      <section className="space-y-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold tracking-tight">Comptes arbitres</h2>
            <p className="text-sm text-[var(--muted)]">
              <strong>{activatedIds.size}</strong> arbitre(s) actif(s) sur {refereeById.size} ont activé leur espace.
              Mot de passe oublié : l&apos;arbitre passe par « Mot de passe oublié ? », ou générez-lui un lien ou des
              identifiants depuis sa fiche. Changez le rôle pour faire d&apos;un arbitre un répartiteur ou un admin.
              Supprimer un compte ne touche pas à la fiche : l&apos;arbitre pourra le réactiver.
            </p>
          </div>
          <div className="flex gap-2 text-xs">
            <Link
              href="/admin/utilisateurs"
              className={vue === "sans-compte" ? "btn-ghost" : "btn btn-primary"}
            >
              Comptes activés ({refereeAccounts.length})
            </Link>
            <Link
              href="/admin/utilisateurs?vue=sans-compte"
              className={vue === "sans-compte" ? "btn btn-primary" : "btn-ghost"}
            >
              Pas encore activé ({notActivated.length})
            </Link>
          </div>
        </div>

        {vue === "sans-compte" ? (
          notActivated.length === 0 ? (
            <p className="text-sm text-[var(--success)]">Tous les arbitres actifs ont activé leur espace.</p>
          ) : (
            <div className="table-shell table-cards overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr>
                    <th className="px-3 py-2 font-medium">Arbitre</th>
                    <th className="px-3 py-2 font-medium">Licence</th>
                    <th className="px-3 py-2 font-medium">Club</th>
                    <th className="px-3 py-2" />
                  </tr>
                </thead>
                <tbody>
                  {notActivated.map((r) => (
                    <tr key={r.id}>
                      <td className="tc-team px-3 py-2 whitespace-nowrap">
                        {r.lastName} {r.firstName}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="Licence">
                        {r.licenseNumber ?? <span className="text-[var(--warning)]">aucune : lien personnel requis</span>}
                      </td>
                      <td className="px-3 py-2 text-[var(--muted)]" data-label="Club">{r.zone ?? ""}</td>
                      <td className="tc-actions px-3 py-2 text-right whitespace-nowrap">
                        <Link href={`/arbitres/${r.id}`} className="text-xs text-[var(--accent)] hover:underline">
                          Fiche / lien personnel
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : refereeAccounts.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">Aucun arbitre n&apos;a encore activé son espace.</p>
        ) : (
          <>
          <TableSearch targetId="comptes-arbitres" />
          <div id="comptes-arbitres" className="table-shell table-cards overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="px-3 py-2 font-medium">Arbitre</th>
                  <th className="px-3 py-2 font-medium">E-mail de connexion</th>
                  <th className="px-3 py-2 font-medium">Activé le</th>
                  <th className="px-3 py-2 font-medium">Dernière connexion</th>
                  <th className="px-3 py-2 font-medium">Rôle</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {refereeAccounts.map((p) => {
                  const referee = p.refereeId ? refereeById.get(p.refereeId) : undefined;
                  const searchText = `${referee ? `${referee.lastName} ${referee.firstName} ${referee.firstName} ${referee.lastName}` : p.name} ${p.email}`
                    .normalize("NFD")
                    .replace(/[\u0300-\u036f]/g, "")
                    .toLowerCase();
                  return (
                    <tr key={p.id} data-search={searchText}>
                      <td className="tc-team px-3 py-2 whitespace-nowrap">
                        {referee ? (
                          <Link href={`/arbitres/${referee.id}`} className="hover:underline">
                            {referee.lastName} {referee.firstName}
                          </Link>
                        ) : (
                          <span>
                            {p.name} <span className="text-xs text-[var(--warning)]">(fiche inactive ou introuvable)</span>
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="E-mail de connexion">{p.email}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="Activé le">{formatWhen(p.createdAt)}</td>
                      <td className="px-3 py-2 whitespace-nowrap text-[var(--muted)]" data-label="Dernière connexion">{formatWhen(lastSignIn.get(p.id))}</td>
                      <td className="px-3 py-2" data-label="Rôle">
                        <form action={changeRole} className="flex items-center gap-2">
                          <input type="hidden" name="id" value={p.id} />
                          <select name="role" defaultValue="ARBITRE" className="input text-xs" aria-label={`Rôle de ${p.name}`}>
                            <option value="ARBITRE">Arbitre</option>
                            <option value="REPARTITEUR">Répartiteur</option>
                            <option value="ADMIN">Admin</option>
                          </select>
                          <ConfirmSubmitButton
                            confirmMessage={`Changer le rôle de ${p.name} ? Un répartiteur ou un admin accède à toutes les désignations et aux données des arbitres.`}
                            className="btn btn-secondary text-xs"
                          >
                            Appliquer
                          </ConfirmSubmitButton>
                        </form>
                      </td>
                      <td className="tc-actions px-3 py-2 text-right whitespace-nowrap">
                        <form action={deleteUser}>
                          <input type="hidden" name="id" value={p.id} />
                          <ConfirmSubmitButton
                            confirmMessage={`Supprimer le compte de connexion de ${p.name} ? Sa fiche et ses disponibilités sont conservées ; il pourra réactiver son espace.`}
                            className="btn-danger text-xs"
                          >
                            Supprimer le compte
                          </ConfirmSubmitButton>
                        </form>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </>
        )}
      </section>
    </div>
  );
}
