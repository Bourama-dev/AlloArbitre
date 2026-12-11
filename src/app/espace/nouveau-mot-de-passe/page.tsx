import { redirect } from "next/navigation";
import { MIN_PASSWORD_LENGTH } from "@/lib/referee-auth";
import { createClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

/**
 * Changement de mot de passe obligatoire à la première connexion d'un compte
 * créé avec identifiants (app_metadata.mustChangePassword, voir proxy.ts).
 */
export default async function NewPasswordPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;

  async function change(formData: FormData) {
    "use server";
    const password = String(formData.get("password") ?? "");
    const confirm = String(formData.get("confirm") ?? "");
    if (password.length < MIN_PASSWORD_LENGTH || password !== confirm) {
      redirect(
        "/espace/nouveau-mot-de-passe?error=" +
          encodeURIComponent(`Mots de passe différents ou trop courts (${MIN_PASSWORD_LENGTH} caractères minimum).`)
      );
    }
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (!data.user) redirect("/espace/connexion");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    if (updateError) {
      redirect("/espace/nouveau-mot-de-passe?error=" + encodeURIComponent("Changement impossible : " + updateError.message));
    }
    // Le drapeau n'est levé que par le serveur : l'utilisateur ne peut pas modifier son app_metadata.
    const { error: flagError } = await supabaseAdmin.auth.admin.updateUserById(data.user.id, {
      app_metadata: { ...data.user.app_metadata, mustChangePassword: false },
    });
    if (flagError) console.error("[nouveau-mot-de-passe] drapeau :", flagError.message);
    redirect("/espace?mdp=1");
  }

  async function logout() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/espace/connexion");
  }

  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="w-full max-w-sm card p-6">
        <h1 className="text-xl font-semibold tracking-tight mb-1">Choisissez votre mot de passe</h1>
        <p className="text-sm text-[var(--muted)] mb-5">
          Le mot de passe reçu est provisoire : choisissez le vôtre pour accéder à votre espace.
        </p>
        {error && <p className="mb-4 text-sm text-[var(--danger)]">{decodeURIComponent(error)}</p>}
        <form action={change} className="space-y-3">
          <div>
            <label className="block text-sm mb-1" htmlFor="password">
              Nouveau mot de passe ({MIN_PASSWORD_LENGTH} caractères minimum)
            </label>
            <input
              id="password"
              name="password"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className="input w-full"
            />
          </div>
          <div>
            <label className="block text-sm mb-1" htmlFor="confirm">
              Confirmez le mot de passe
            </label>
            <input
              id="confirm"
              name="confirm"
              type="password"
              required
              minLength={MIN_PASSWORD_LENGTH}
              autoComplete="new-password"
              className="input w-full"
            />
          </div>
          <button type="submit" className="btn btn-primary w-full">
            Enregistrer et continuer
          </button>
        </form>
        <form action={logout} className="mt-3">
          <button type="submit" className="text-xs text-[var(--muted)] underline">
            Se déconnecter
          </button>
        </form>
      </div>
    </div>
  );
}
