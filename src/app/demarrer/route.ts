import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/**
 * Point d'entrée de l'application installée (start_url du manifeste) : envoie
 * chacun au bon endroit. Arbitre connecté → son espace ; staff connecté →
 * tableau de bord ; personne de connecté → connexion arbitre (la majorité des
 * utilisateurs), qui propose aussi le lien vers la connexion du staff.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  let target = "/espace/connexion";
  try {
    const supabase = await createClient();
    const { data } = await supabase.auth.getUser();
    if (data.user) target = data.user.app_metadata?.role === "ARBITRE" ? "/espace" : "/";
  } catch {
    /* session illisible : connexion arbitre */
  }
  return NextResponse.redirect(new URL(target, url));
}
