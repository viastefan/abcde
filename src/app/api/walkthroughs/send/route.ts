import { logged } from "@/lib/logged";
import { NextResponse } from "next/server";
import { esc, mailLayout, sendMail } from "@/lib/mail";
import { currentUser } from "@/lib/session";
import { listJson, putJson } from "@/lib/store";
import type { Walkthrough } from "@/lib/types";

const walkPath = (email: string, id: string) =>
  `tmax/walks/${encodeURIComponent(email.toLowerCase())}/${id}.json`;
const walkPrefix = (email: string) => `tmax/walks/${encodeURIComponent(email.toLowerCase())}/`;

/** Rundgang-Bericht an die Gegenseite mailen (automatisch nach Abschluss). */
async function runPost(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const id = String(body.id || "");
  const to = String(body.to || "").trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) {
    return NextResponse.json({ error: "Gültige Empfänger-Adresse wird gebraucht." }, { status: 400 });
  }
  const walks = await listJson<Walkthrough>(walkPrefix(user.email));
  const walk = walks.find((w) => w.id === id);
  if (!walk) return NextResponse.json({ error: "Rundgang nicht gefunden." }, { status: 404 });
  if (!walk.report) {
    return NextResponse.json({ error: "Bitte den Rundgang zuerst abschließen." }, { status: 400 });
  }

  const summaryHtml = esc(walk.report.summary).replace(/\n/g, "<br>");
  const sent = await sendMail({
    to,
    replyTo: null,
    subject: `Rundgang-Bericht: ${walk.title}`,
    html: mailLayout({
      headline: `Rundgang: ${walk.title}`,
      preheader: `Der abgeschlossene Rundgang-Bericht zu ${walk.title}.`,
      // leadHtml statt lead: Die Zusammenfassung ist bereits escaped
      // und trägt <br>-Umbrüche — über den Klartext-Lead würde das
      // Layout sie ein zweites Mal escapen und der Empfänger sähe
      // rohe Tags statt des Berichts (Fix, Nr. 125).
      leadHtml: summaryHtml,
      signoff: user.name,
    }),
  });
  if (!sent) {
    return NextResponse.json(
      { error: "Die Mail konnte gerade nicht gesendet werden. Bitte versuche es später noch einmal." },
      { status: 503 },
    );
  }
  walk.report.sentTo = to;
  walk.report.sentAt = new Date().toISOString();
  await putJson(walkPath(user.email, walk.id), walk);
  return NextResponse.json({ walk });
}

export const POST = logged("objekt", runPost, () => "Rundgang-Bericht verschickt");
