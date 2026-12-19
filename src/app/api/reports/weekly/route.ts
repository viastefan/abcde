import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { BRAND } from "@/lib/brand";
import { companyOfUser } from "@/lib/company";
import { mailLayout, sendMail } from "@/lib/mail";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { companyAutomations, formatDuration, netMs, type Shift } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

/** Automatisierung: Wochenbericht an die eigene Adresse mailen. */
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  // Automation „Freitags-Wochenberichte" (9.5): Ist sie in der Firma
  // ausgeschaltet, wird ehrlich nichts versendet.
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (company && !companyAutomations(company).weeklyReport) {
    return NextResponse.json(
      { error: "Die Wochenberichte sind in deiner Firma ausgeschaltet.", sent: false },
      { status: 409 },
    );
  }
  const now = new Date();
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const sunday = new Date(monday);
  sunday.setDate(sunday.getDate() + 7);

  const shifts = (await listJson<Shift>(shiftPrefix(user.email))).filter((s) => {
    const t = new Date(s.startAt).getTime();
    return t >= monday.getTime() && t < sunday.getTime() && s.status === "done";
  });
  const total = shifts.reduce((sum, s) => sum + netMs(s), 0);
  const days = new Set(shifts.map((s) => new Date(s.startAt).toDateString())).size;
  const fmt = (d: Date) => d.toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit" });
  const lastDay = new Date(sunday);
  lastDay.setDate(lastDay.getDate() - 1);

  const sent = await sendMail({
    to: user.email,
    subject: `Dein Wochenbericht (${fmt(monday)} – ${fmt(lastDay)})`,
    html: mailLayout({
      headline: `${formatDuration(total)} diese Woche.`,
      preheader: `Dein Wochenbericht: ${shifts.length} abgeschlossene Schichten, ${formatDuration(total)} gesamt.`,
      greetName: (user.name || "").split(" ")[0] || undefined,
      lead: `Vom ${fmt(monday)} bis ${fmt(lastDay)} hast du an ${days} ${days === 1 ? "Tag" : "Tagen"} gearbeitet, ${shifts.length} ${shifts.length === 1 ? "Schicht" : "Schichten"} insgesamt.`,
      ctaLabel: `${BRAND.name} öffnen`,
      ctaHref: process.env.NEXT_PUBLIC_APP_URL ? `${process.env.NEXT_PUBLIC_APP_URL}/app` : undefined,
    }),
  });
  if (!sent) {
    return NextResponse.json(
      { error: "Die Mail konnte gerade nicht gesendet werden. Bitte versuche es später noch einmal.", sent: false },
      { status: 503 },
    );
  }
  return NextResponse.json({ sent: true });
}
