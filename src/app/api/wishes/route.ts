import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { shapeWish, type WishShape } from "@/lib/ai/wish-shape";
import { findUser } from "@/lib/auth";
import { companyOfUser } from "@/lib/company";
import { mailLayout, sendMail } from "@/lib/mail";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import { listJson, putJson } from "@/lib/store";
import { tarifIdOf } from "@/lib/tarif";

/**
 * Live-Anpassung (Stefan, 13.12.2026): Wer etwas in Stundello vermisst,
 * schreibt es in ein Feld. Der Wunsch landet beim Stundello-Team (Mail an
 * SCHIFTA_LEADS_TO), die KI formt daraus einen klaren Auftrag, und die
 * Person sieht hier jederzeit, wo ihr Wunsch steht.
 */

export type AppWish = {
  id: string;
  companyId: string;
  email: string;
  name: string;
  text: string;
  shape?: WishShape | null;
  tarif: string;
  status: "eingegangen" | "in_arbeit" | "live" | "abgelehnt";
  createdAt: string;
};

const prefix = (cid: string) => `tmax/app-wishes/${cid}/`;

async function ctx() {
  const s = await currentUser();
  if (!s) return null;
  const me = await findUser(s.email);
  if (!me) return null;
  const company = await companyOfUser(me);
  if (!company) return null;
  return { me, company };
}

export async function GET() {
  const c = await ctx();
  if (!c) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const all = await listJson<AppWish>(prefix(c.company.id));
  const mine = all
    .filter((w) => w.email === c.me.email.toLowerCase())
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 20);
  return NextResponse.json({ wishes: mine, tarif: tarifIdOf(c.company) });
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
  const shape = c.me.aiConsentAt ? await shapeWish(c.company.id, text) : null;
  const wish: AppWish = {
    id: randomUUID(),
    companyId: c.company.id,
    email: c.me.email.toLowerCase(),
    name: c.me.name,
    text,
    shape,
    tarif: tarifIdOf(c.company),
    status: "eingegangen",
    createdAt: new Date().toISOString(),
  };
  await putJson(`${prefix(c.company.id)}${wish.id}.json`, wish);

  const to = (process.env.SCHIFTA_LEADS_TO || "").split(",")[0]?.trim();
  if (to) {
    const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch] as string);
    await sendMail({
      to,
      subject: `Wunsch (${wish.tarif}): ${shape?.titel || text.slice(0, 50)}`,
      html: mailLayout({
        headline: shape?.titel || "Neuer Wunsch",
        leadHtml: `<p><b>${esc(c.company.name)}</b>, ${esc(c.me.name)} (${esc(wish.tarif)})</p><p>${esc(text)}</p>${shape ? `<p>KI: ${esc(shape.satz)} (${esc(shape.bereich)})</p>` : ""}`,
      }),
    }).catch(() => false);
  }
  return NextResponse.json({ wish });
}
