"use client";

import { useState, useTransition } from "react";
import { generateCredentials } from "@/lib/actions/referee-access-actions";
import { CopyText } from "@/components/copy-text";

/**
 * Crée le compte de l'arbitre avec identifiant + mot de passe générés (ou
 * réinitialise son mot de passe), à envoyer en privé : alternative au lien personnel.
 */
export function CredentialsButton({ refereeId, firstName, hasAccount }: { refereeId: string; firstName: string; hasAccount: boolean }) {
  const [pending, startTransition] = useTransition();
  const [message, setMessage] = useState<string | null>(null);
  const [created, setCreated] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  function generate() {
    if (hasAccount || created === false) {
      if (!window.confirm("Un nouveau mot de passe va remplacer l'ancien : l'arbitre devra utiliser celui-ci. Continuer ?")) return;
    }
    setError(null);
    startTransition(async () => {
      const r = await generateCredentials(refereeId);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      setCreated(r.created);
      setMessage(
        `Bonjour ${firstName}, voici tes identifiants AlloArbitre :\n🔗 ${r.loginUrl}\n👤 Identifiant : ${r.login}\n🔑 Mot de passe : ${r.password}\nCe mot de passe est provisoire et valable 72 h : à ta première connexion, tu choisiras le tien. Merci ! 🏀`
      );
    });
  }

  return (
    <div className="space-y-2">
      <button type="button" onClick={generate} disabled={pending} className="btn btn-secondary text-xs">
        {pending
          ? "Génération…"
          : hasAccount || created !== null
            ? "Réinitialiser avec un nouveau mot de passe"
            : "Créer le compte avec identifiants"}
      </button>
      <p className="text-xs text-[var(--muted)]">
        Alternative au lien : le compte est créé tout de suite avec un mot de passe provisoire, affiché une seule fois et
        valable 72 h (l&apos;arbitre doit le changer à sa première connexion). À envoyer en privé, jamais dans le groupe.
      </p>
      {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
      {message && (
        <div className="space-y-1">
          <p className="text-xs font-medium text-[var(--success)]">
            {created ? "Compte créé." : "Mot de passe réinitialisé."} Copiez ce message maintenant : le mot de passe ne sera plus affiché.
          </p>
          <CopyText text={message} />
        </div>
      )}
    </div>
  );
}
