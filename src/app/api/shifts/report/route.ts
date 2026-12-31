import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { mailLayout, sendMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { storyReportPdf } from "@/lib/pdf";
import { berlinDateStr } from "@/lib/planist";
import { logShiftEvent } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { listJson, putJson } from "@/lib/store";
import { formatDuration, netMs, type Shift } from "@/lib/types";

const shiftPath = (email: string, id: string) =>
  `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const shiftPrefix = (email: string) => `tmax/shifts/${encodeURIComponent(email.toLowerCase())}/`;

async function ownShift(email: string, id: string): Promise<Shift | null> {
  const shifts = await listJson<Shift>(shiftPrefix(email));
  return shifts.find((s) => s.id === id) || null;
}

function dateDe(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
}

/** Session-Bericht als PDF ansehen/herunterladen (?id=…). */
export async function GET(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const id = new URL(req.url).searchParams.get("id") || "";
  const shift = await ownShift(user.email, id);
  if (!shift) return NextResponse.json({ error: "Schicht nicht gefunden." }, { status: 404 });
  if (shift.status !== "done") {
    return NextResponse.json({ error: "Der Bericht entsteht nach dem Stopp der Session." }, { status: 400 });
  }
  const pdf = await storyReportPdf(shift, user.name);
  const day = berlinDateStr(shift.startAt);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="session-bericht-${day}.pdf"`,
    },
  });
}

/**
 * Session-Bericht an die Gegenseite mailen (PDF als Anhang).
 * Ohne RESEND_API_KEY ehrlich 503 — der Versand bleibt „ausstehend",
 * es wird nichts vorgetäuscht. Erst ein echter Versand setzt den Status.
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const to = String(body.to || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return NextResponse.json({ error: "Gültige Empfänger-Adresse wird gebraucht." }, { status: 400 });
  }
  const shift = await ownShift(user.email, id);
  if (!shift) return NextResponse.json({ error: "Schicht nicht gefunden." }, { status: 404 });
  if (shift.status !== "done") {
    return NextResponse.json({ error: "Der Bericht entsteht nach dem Stopp der Session." }, { status: 400 });
  }

  const pdf = await storyReportPdf(shift, user.name);
  const day = berlinDateStr(shift.startAt);
  const moments = shift.story?.length || 0;
  const sent = await sendMail({
    to,
    replyTo: null,
    subject: `Session-Bericht ${dateDe(shift.startAt)}${shift.label ? `: ${shift.label}` : ""}`,
    html: mailLayout({
      headline: `Session-Bericht: ${shift.label || "Schicht"}`,
      preheader: `${formatDuration(netMs(shift))} am ${dateDe(shift.startAt)} — der vollständige Bericht liegt als PDF bei.`,
      lead: `Am ${dateDe(shift.startAt)} wurden ${formatDuration(netMs(shift))} gearbeitet${
        moments ? `, ${moments} ${moments === 1 ? "Moment ist" : "Momente sind"} festgehalten` : ""
      }. Den ganzen Bericht finden Sie im PDF im Anhang.`,
      signoff: user.name,
    }),
    attachments: [{ filename: `session-bericht-${day}.pdf`, contentBase64: pdf.toString("base64") }],
  });
  if (!sent) {
    return NextResponse.json(
      { error: "Die Mail ist noch nicht raus. Sie wird gesendet, sobald der Versand wieder geht.", pending: true },
      { status: 503 },
    );
  }
  shift.storyReport = { sentTo: to, sentAt: new Date().toISOString() };
  await putJson(shiftPath(user.email, shift.id), shift);
  await logShiftEvent(user, shift, "report.create", `Session-Bericht an den Kunden gesendet · ${shift.label || "Ohne Objekt"} · Schicht ${shift.startAt}`);
  // Bericht ist raus → der Admin erfährt es im Benachrichtigungs-Center.
  const me = await findUser(user.email);
  const company = me ? await companyOfUser(me) : null;
  if (company && company.ownerEmail.toLowerCase() !== user.email.toLowerCase()) {
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "report",
      title: "Session-Bericht gesendet",
      body: `${user.name} hat den Session-Bericht${shift.label ? ` „${shift.label}"` : ""} vom ${dateDe(shift.startAt)} an ${to} gesendet.`,
    });
  }
  return NextResponse.json({ shift });
}
