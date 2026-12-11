import { redirect } from "next/navigation";
import { getCurrentUser, getPendingAccount } from "@/lib/current-user";
import { loadDashboard } from "@/lib/dashboard";
import { DashboardView } from "@/components/dashboard-view";

export const dynamic = "force-dynamic";

export default async function Home() {
  // Compte créé via /signup mais pas encore validé : page d'attente, jamais les écrans du staff.
  if (await getPendingAccount()) redirect("/en-attente");
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  const data = await loadDashboard();
  return <DashboardView firstName={user.name.split(" ")[0]} isAdmin={user.role === "ADMIN"} data={data} />;
}
