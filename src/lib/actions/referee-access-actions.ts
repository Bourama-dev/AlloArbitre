"use server";

import { getCurrentUser } from "@/lib/current-user";
import { appUrl } from "@/lib/app-url";
import { createPersonalLink, createRefereeCredentials } from "@/lib/referee-auth";

/**
 * Lien personnel (usage unique, 1 h) vers l'espace d'un arbitre, à lui
 * envoyer en privé : première connexion sans licence/date de naissance, ou
 * mot de passe oublié. Réservé au staff.
 */
export async function generatePersonalLink(refereeId: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Non autorisé." };
  const result = await createPersonalLink(refereeId, appUrl());
  if (!result.ok || !result.url) return { ok: false, error: result.ok ? "Lien indisponible." : result.error };
  return { ok: true, url: result.url };
}

/**
 * Crée le compte de l'arbitre avec un identifiant et un mot de passe générés
 * (ou réinitialise le mot de passe d'un compte existant), à lui envoyer en
 * privé. Alternative au lien personnel. Réservé au staff.
 */
export async function generateCredentials(
  refereeId: string
): Promise<{ ok: true; login: string; password: string; created: boolean; loginUrl: string } | { ok: false; error: string }> {
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: "Non autorisé." };
  const result = await createRefereeCredentials(refereeId);
  if (!result.ok) return result;
  return { ...result, loginUrl: `${appUrl()}/espace/connexion` };
}
