import { randomUUID } from "crypto";
import { after, NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/appurl";
import { findUser } from "@/lib/auth";
import { ANTWORT_AUS_APP, bestaetigen, pushAnsTeam } from "@/lib/anfragen";
import { companyOfUser } from "@/lib/company";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import { esc, mailLayout, sendMail } from "@/lib/mail";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { neuesProblem } from "@/lib/wuensche";

/**
 * Problem melden: aus dem Pop-up nach einem Fehler (Schicht startet nicht) oder beim Schütteln.
 * POST { text?, error?, where?, app?, device? }. Mit einer Fehlermeldung darf der Text leer bleiben: ein Tipp genügt.
 */
const kurz = (v: unknown, n: number) => String(v ?? "").replace(/[\u0000-\u0009\u000b-\u001f]/g, " ").trim().slice(0, n);

export async function POST(req: Request) {
  const s = await currentUser();
  const me = s ? await findUser(s.email) : null;
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const error = kurz(body?.error, 300);
  const text = kurz(body?.text, 1500);
  // Antwort auf eine persönliche Nachricht von uns: ein „Danke" darf kurz sein und braucht keine Bestätigung.
  const antwort = body?.antwort === true;
  if (!error && text.length < (antwort ? 1 : 6)) return NextResponse.json({ error: "Schreib kurz, was nicht klappt." }, { status: 400 });
  if (!(await rateLimitOk(`problem:${me.email.toLowerCase()}`, 12, 24 * 3600_000))) {
    return NextResponse.json({ error: "Deine Meldungen von heute sind da. Wir melden uns." }, { status: 429 });
  }
  const company = await companyOfUser(me);
  const technik = antwort ? ANTWORT_AUS_APP : [["Meldung", error], ["Wo", kurz(body?.where, 80)], ["App", kurz(body?.app, 80)], ["Gerät", kurz(body?.device, 120)]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n");
  const p = await neuesProblem(company, me, text || error, technik, randomUUID());
  // Beispiel-Konten lösen nichts aus: kein Push, keine Mail.
  if (!s?.demo && !company?.demo) after(async () => {
    await pushAnsTeam("support", p.id);
    // Wer selbst etwas schreibt, bekommt gleich Bescheid. Ein Tipp auf „Melden" nach einem Fehler braucht keine Mail.
    if (text && !antwort) await bestaetigen(me.email);
    await sendMail({
      to: KONTAKT_MAIL,
      replyTo: me.email,
      subject: `Problem: ${(text || error).slice(0, 60)} (${p.nr})`,
      html: mailLayout({
        headline: "Jemand braucht Hilfe",
        leadHtml: `<p><b>${esc(company?.name || "Ohne Firma")}</b>, ${esc(me.name)}, ${esc(me.email)}</p><p>${esc(p.text)}</p>${technik ? `<p>${esc(technik).replace(/\n/g, "<br>")}</p>` : ""}`,
        ctaLabel: "Ansehen und antworten",
        ctaHref: `${appBaseUrl()}/anfragen?id=${p.id}`,
      }),
    }).catch(() => false);
  });
  return NextResponse.json({ ok: true, nr: p.nr });
}
