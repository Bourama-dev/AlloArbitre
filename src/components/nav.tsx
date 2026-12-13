import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppNav, type AppNavLink } from "@/components/app-nav";

type NavUser = {
  name?: string | null;
  email?: string | null;
  role: "ADMIN" | "REPARTITEUR";
};

// Onglets principaux : barre du bas sur mobile (4 + « Plus »), haut du rail
// latéral sur grand écran.
const tabs: AppNavLink[] = [
  { href: "/", label: "Accueil", icon: "accueil" },
  { href: "/matchs", label: "Matchs", icon: "matchs", also: ["/controles"] },
  { href: "/arbitres", label: "Arbitres", icon: "arbitres" },
  { href: "/disponibilites", label: "Disponibilités", shortLabel: "Dispos", icon: "dispos" },
];

const more: AppNavLink[] = [
  { href: "/statistiques", label: "Rapports", icon: "stats", also: ["/export"] },
  { href: "/reglement", label: "Règles", icon: "reglement" },
  { href: "/communication", label: "Communication", icon: "communication" },
  { href: "/espace/boite-a-outils", label: "Boîte à outils", icon: "export" },
];

const adminLinks: AppNavLink[] = [
  { href: "/admin/divisions", label: "Divisions et groupes", shortLabel: "Divisions", icon: "admin" },
  { href: "/admin/import", label: "Import matchs", icon: "admin" },
  { href: "/admin/utilisateurs", label: "Utilisateurs", icon: "admin" },
  { href: "/admin/notifications", label: "Notifications", icon: "communication" },
];

export function Nav({ user }: { user: NavUser }) {
  async function logout() {
    "use server";
    const supabase = await createClient();
    await supabase.auth.signOut();
    redirect("/login");
  }

  return (
    <AppNav
      tabs={tabs}
      more={more}
      admin={user.role === "ADMIN" ? adminLinks : undefined}
      userLabel={user.name ?? user.email ?? ""}
      logoutAction={logout}
    />
  );
}
