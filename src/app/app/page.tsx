import { redirect } from "next/navigation";
import { currentUser } from "@/lib/session";
import AppShell from "@/components/AppShell";

export default async function AppPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  return <AppShell userName={user.name} />;
}
