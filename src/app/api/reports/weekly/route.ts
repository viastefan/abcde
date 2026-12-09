import { NextResponse } from "next/server";
import { BRAND } from "@/lib/brand";
import { esc, mailLayout, sendMail } from "@/lib/mail";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { formatDuration, netMs, type Shift } from "@/lib/types";

const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

/** Automatisierung: Wochenbericht an die eigene Adresse mailen. */
export async function POST() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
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
  const fmt = (d: Date) => d.toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit" });
  const lastDay = new Date(sunday);
  lastDay.setDate(lastDay.getDate() - 1);

  const sent = await sendMail({
    to: user.email,
    subject: `Dein Wochenbericht (${fmt(monday)} – ${fmt(lastDay)})`,
    html: mailLayout({
      headline: `${formatDuration(total)} diese Woche.`,
      lead: `Du hast an ${days} ${days === 1 ? "Tag" : "Tagen"} gearbeitet — ${shifts.length} abgeschlossene Schichten vom ${esc(fmt(monday))} bis ${esc(fmt(lastDay))}. Weiter so.`,
      ctaLabel: `${BRAND.name} öffnen`,
      ctaHref: process.env.NEXT_PUBLIC_APP_URL ? `${process.env.NEXT_PUBLIC_APP_URL}/app` : undefined,
    }),
  });
  if (!sent) {
    return NextResponse.json(
      { error: "Mail wurde nicht gesendet — der Mail-Schlüssel ist im Projekt noch nicht hinterlegt.", sent: false },
      { status: 503 },
    );
  }
  return NextResponse.json({ sent: true });
}
