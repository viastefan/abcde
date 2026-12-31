import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/appurl";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { garantieAktiv } from "@/lib/garantie";
import { KONTAKT_MAIL } from "@/lib/kontakt";
import { esc, mailLayout, sendMail } from "@/lib/mail";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { listJson } from "@/lib/store";
import { tarifIdOf } from "@/lib/tarif";
import { neuerWunsch, OHNE_FIRMA, wunschErgaenzen, wunschNr, wunschPrefix, type AppWish } from "@/lib/wuensche";

/**
 * Wünsche an Stundello: schreiben, sofort eine Antwort bekommen, jederzeit sehen, wo der Wunsch steht.
 * Ablauf und Regeln: lib/wuensche.ts. POST { text } ist neu, POST { id, text } beantwortet eine Rückfrage.
 */
async function ctx() {
  const s = await currentUser();
  if (!s) return null;
  const me = await findUser(s.email);
  if (!me) return null;
  // Auch ohne Firma: Wer beim Beitreten hängt, schreibt uns genau dann. Vorher stand da „Bitte melde dich neu an.“ (31.12.2026).
  return { me, company: await companyOfUser(me) };
}

export async function GET() {
  const c = await ctx();
  if (!c) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  // Was vor dem Beitritt geschrieben wurde, bleibt nach dem Beitritt stehen.
  const all = (await Promise.all([...new Set([c.company?.id || OHNE_FIRMA, OHNE_FIRMA])].map((id) => listJson<AppWish>(wunschPrefix(id))))).flat();
  const mine = all
    .filter((w) => w.email === c.me.email.toLowerCase())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20)
    .map((w) => ({ ...w, nr: w.nr || wunschNr(w.id) }));
  return NextResponse.json({
    wishes: mine, tarif: tarifIdOf(c.company), garantie: garantieAktiv(c.company) ? c.company!.garantie!.bis : null,
    inhaber: c.company?.ownerEmail === c.me.email.toLowerCase(),
  });
}

export async function POST(req: Request) {
  const c = await ctx();
  if (!c) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => null);
  const text = String(body?.text || "").trim();
  if (text.length < 6) return NextResponse.json({ error: "Schreib kurz, was Stundello noch können soll." }, { status: 400 });
  if (text.length > 1500) return NextResponse.json({ error: "Bitte etwas kürzer." }, { status: 400 });
  if (!(await rateLimitOk(`wish:${c.me.email.toLowerCase()}`, 10, 24 * 3600_000))) {
    return NextResponse.json({ error: "Heute sind schon viele Wünsche da. Morgen wieder." }, { status: 429 });
  }
  const alt = typeof body?.id === "string" ? await wunschErgaenzen(c.company, c.me, body.id, text) : null;
  if (body?.id && !alt) return NextResponse.json({ error: "Diese Rückfrage ist schon erledigt." }, { status: 409 });
  const wish = alt || (await neuerWunsch(c.company, c.me, text, randomUUID()));

  // Das Team bekommt nur Post, wenn es etwas zu tun gibt: angenommen, gesammelt oder von Hand zu prüfen.
  if (wish.schritt !== "gibt_es" && wish.schritt !== "frage") {
    const was = wish.schritt === "angenommen" ? "Angenommen" : wish.schritt === "gesammelt" ? "Gesammelt" : "Bitte prüfen";
    await sendMail({
      to: KONTAKT_MAIL,
      subject: `${was}: ${wish.shape?.titel || text.slice(0, 50)} (${wish.nr})`,
      html: mailLayout({
        headline: wish.shape?.titel || "Neuer Wunsch",
        leadHtml: `<p><b>${esc(c.company?.name || "Ohne Firma")}</b>, ${esc(c.me.name)}, ${esc(wish.tarif)}${wish.garantie ? ", mit Wunsch-Garantie" : ""}</p><p>${esc(wish.text)}</p>${wish.shape ? `<p>Auftrag: ${esc(wish.shape.satz)} (${esc(wish.shape.bereich)})</p>` : ""}`,
        ctaLabel: "Zur Wunschliste",
        ctaHref: `${appBaseUrl()}/wunschliste`,
      }),
    }).catch(() => false);
  }
  return NextResponse.json({ wish });
}
