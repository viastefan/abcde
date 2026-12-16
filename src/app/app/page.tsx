import { redirect } from "next/navigation";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import AppShell from "@/components/AppShell";

type Query = Record<string, string | string[] | undefined>;

export default async function AppPage({ searchParams }: { searchParams: Promise<Query> }) {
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
  // In der iPhone-App eingebettet: gleich der richtige Bereich, ohne vorher „Heute" aufblitzen zu lassen.
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  const start = one("embed") === "1" ? { section: one("section"), tab: one("tab"), view: one("view"), device: one("device") } : undefined;
  return (
    <AppShell
      start={start}
      userName={user.name}
      userEmail={user.email}
      userRole={user.role}
      userAvatarUrl={me?.avatarUrl}
      memberRole={me?.memberRole || "worker"}
      demo={Boolean(user.demo)}
    />
  );
}
