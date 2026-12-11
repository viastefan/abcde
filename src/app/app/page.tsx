import { redirect } from "next/navigation";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import AppShell from "@/components/AppShell";

export default async function AppPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const me = await findUser(user.email);
  // Vorläufiger Zugang: Erst das eigene Passwort vergeben — vorher
  // kommt niemand in die App (erzwungener Schritt, Bündel 3).
  if (me?.mustSetPassword) redirect("/passwort-setzen");
  return (
    <AppShell
      userName={user.name}
      userEmail={user.email}
      userRole={user.role}
      userAvatarUrl={me?.avatarUrl}
      memberRole={me?.memberRole || "worker"}
      demo={Boolean(user.demo)}
    />
  );
}
