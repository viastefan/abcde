import { redirect } from "next/navigation";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import AppShell from "@/components/AppShell";

export default async function AppPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const me = await findUser(user.email);
  return (
    <AppShell
      userName={user.name}
      userEmail={user.email}
      userRole={user.role}
      memberRole={me?.memberRole || "worker"}
    />
  );
}
