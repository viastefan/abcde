import { redirect } from "next/navigation";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import MobileGate from "@/components/MobileGate";
import { mobileGate } from "@/lib/mobile-gate";
import AppShell from "@/components/AppShell";
import GrowingFields from "@/components/GrowingFields";

type Query = Record<string, string | string[] | undefined>;

export default async function AppPage({ searchParams }: { searchParams: Promise<Query> }) {
  const q = await searchParams;
  const user = await currentUser();
  if (!user) redirect("/login");
  // Die Demo von der Website darf man gleich im Browser ansehen.
  const gate = user.demo ? null : await mobileGate(q);
  if (gate) return <MobileGate {...gate} />;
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
  const one = (k: string) => (typeof q[k] === "string" ? (q[k] as string) : undefined);
  const start = one("embed") === "1" ? { section: one("section"), tab: one("tab"), view: one("view"), device: one("device") } : undefined;
  return (
    <>
      <GrowingFields />
      <AppShell
        start={start}
        userName={user.name}
        userEmail={user.email}
        userRole={user.role}
        userAvatarUrl={me?.avatarUrl}
        memberRole={me?.memberRole || "worker"}
        demo={Boolean(user.demo)}
      />
    </>
  );
}
