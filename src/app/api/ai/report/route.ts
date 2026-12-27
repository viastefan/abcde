import { randomUUID } from "crypto";
import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { SUPPORT } from "@/lib/chat-safety";
import { companyOfUser } from "@/lib/company";
import { mailLayout, sendMail } from "@/lib/mail";
import { currentUser } from "@/lib/session";
import { listPaths, putJson } from "@/lib/store";

/**
 * Antwort von Nello melden, direkt in der App. Google Play und Apple verlangen das
 * für KI-Antworten. Gespeichert wird nur, was die Person selbst meldet.
 */
export async function POST(req: Request) {
  const session = await currentUser();
  const me = session && (await findUser(session.email));
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const b = (await req.json().catch(() => ({}))) as { question?: unknown; answer?: unknown; why?: unknown };
  const text = (v: unknown) => (typeof v === "string" ? v.trim().slice(0, 4000) : "");
  const question = text(b.question), answer = text(b.answer), why = text(b.why).slice(0, 200);
  if (!answer) return NextResponse.json({ error: "Die Antwort fehlt." }, { status: 400 });
  const company = await companyOfUser(me);
  const day = new Date().toISOString().slice(0, 10);
  const dir = `tmax/ai-reports/${company?.id || "ohne"}/${day}/`;
  // Höchstens 20 am Tag je Firma: genug für jeden echten Fall, zu wenig zum Fluten.
  if ((await listPaths(dir)).length >= 20) return NextResponse.json({ ok: true });
  const id = randomUUID();
  await putJson(`${dir}${id}.json`, { id, at: new Date().toISOString(), by: me.email, question, answer, ...(why ? { why } : {}) });
  if (!company?.demo) {
    await sendMail({
      to: process.env.SCHIFTA_LEADS_TO || SUPPORT,
      subject: "Nello: Antwort gemeldet",
      html: mailLayout({ headline: "Gemeldete Antwort", lead: "Jemand hat eine Antwort von Nello gemeldet.", more: [`Frage: ${question || "keine"}`, `Antwort: ${answer}`, ...(why ? [`Grund: ${why}`] : []), `Von: ${me.email}`, `Kennung: ${id}`] }),
    }).catch(() => undefined);
  }
  return NextResponse.json({ ok: true });
}
