import { redirect } from "next/navigation";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import AppShell from "@/components/AppShell";

export default async function AppPage() {
  const user = await currentUser();
  if (!user) redirect("/login");
  const me = await findUser(user.email);
  // Alt-Zugänge aus der Passwort-Zeit heilen sich selbst: Der
  // Passwort-Zwang (mustSetPassword) ist seit dem Code-Login
  // wirkungslos — Felder still bereinigen statt umzuleiten.
  if (me && (me.mustSetPassword || me.tempPasswordHash)) {
    const { clearLegacyAccessFields } = await import("@/lib/access");
    const { saveUser } = await import("@/lib/auth");
    await saveUser(clearLegacyAccessFields(me)).catch(() => null);
  }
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
