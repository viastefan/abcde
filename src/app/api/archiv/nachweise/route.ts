/**
 * Nachweise an der Karte, angemeldet (M1, lib/nachweise). Die Person sieht alles von sich; die Leitung mit
 * `person=<E-Mail>` nur, was zur eigenen Firma gehört.
 *   GET  [?person=]              Liste und verlangte Unterlagen
 *   GET  ?id=…[&person=]         PDF zu einem Nachweis
 *   POST { action: "upload", person?, art, titel, datum?, fuer?, seiten: [Data-URL] }
 *   POST { action: "loeschen", id, person? }   nur, was man selbst hochgeladen hat
 */
import { NextResponse } from "next/server";
import { verlangteUnterlagen } from "@/lib/anstellung";
import { recordAudit } from "@/lib/audit";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { ladeHoch, listUploads, loescheUpload, nachweiseVon, nachweisPdf } from "@/lib/nachweise";
import { rateLimitOk } from "@/lib/ratelimit";
import { currentUser } from "@/lib/session";
import type { Company, StoredUser } from "@/lib/types";

export const maxDuration = 60;
const HEAD = { "Cache-Control": "no-store" };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: HEAD });
const nichts = () => json({ error: "Nicht gefunden." }, 404);

type Ctx = { me: StoredUser; person: StoredUser; company: Company | null; nur?: string; member: boolean };

async function context(wanted: unknown): Promise<Ctx | Response> {
  const session = await currentUser();
  if (!session) return json({ error: "Bitte melde dich neu an." }, 401);
  const me = await findUser(session.email);
  if (!me) return json({ error: "Bitte melde dich neu an." }, 401);
  const email = String(wanted || "").trim().toLowerCase();
  if (!email || email === me.email.toLowerCase()) return { me, person: me, company: await companyOfUser(me), member: true };
  const company = await adminCompanyOf(me);
  const person = company ? await findUser(email) : null;
  if (!company || !person) return nichts();
  const member = company.ownerEmail === email || (await companyMembers(company.id)).some((m) => m.email.toLowerCase() === email);
  // Auch Ausgeschiedene: was zur eigenen Firma gehört, bleibt lesbar. Ohne beides gibt es die Person hier nicht.
  if (!member && !(await nachweiseVon(person, company.id)).length) return nichts();
  return { me, person, company, nur: company.id, member };
}

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  const c = await context(q.get("person"));
  if (c instanceof Response) return c;
  const id = q.get("id");
  if (id) {
    const pdf = await nachweisPdf(c.person, id, c.nur);
    if (!pdf) return nichts();
    return new NextResponse(new Uint8Array(pdf.data), { headers: { ...HEAD, "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${pdf.name}"`, "X-Content-Type-Options": "nosniff" } });
  }
  const mail = c.me.email.toLowerCase();
  // `meins`: selbst abgelegt, also auch selbst zurückzunehmen. Die Apps zeigen „Löschen" nur dort.
  const meine = new Set((await listUploads(c.person.email)).filter((u) => u.vonEmail === mail).map((u) => `u.${u.id}`));
  return json({
    person: { name: c.person.name, email: c.person.email.toLowerCase() },
    nachweise: (await nachweiseVon(c.person, c.nur)).map((n) => (meine.has(n.id) ? { ...n, meins: true } : n)),
    verlangt: c.company ? await verlangteUnterlagen(c.person, c.company.id) : [],
    darfHochladen: Boolean(c.company) && c.member,
    ich: mail,
  });
}

export async function POST(req: Request) {
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const c = await context(body.person);
  if (c instanceof Response) return c;
  if (body.action === "loeschen") {
    const gone = await loescheUpload(c.person.email, String(body.id || ""), c.me.email, c.nur);
    if (!gone) return nichts();
    await recordAudit({ actorEmail: c.me.email, actorName: c.me.name, targetEmail: c.person.email, action: "document.delete", summary: `Nachweis „${gone.titel}" zurückgenommen` }).catch(() => undefined);
    return json({ ok: true });
  }
  if (body.action !== "upload") return json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, 400);
  if (!c.company || !c.member) return json({ error: "Unterlagen ablegen geht, sobald die Person zu einer Firma gehört." }, 400);
  if (!(await rateLimitOk(`nachweis-up:${c.me.email.toLowerCase()}`, 30, 60 * 60_000))) return json({ error: "Zu viele Uploads. Bitte warte eine Stunde." }, 429);
  const r = await ladeHoch({ person: c.person, by: c.me, company: c.company, art: body.art, titel: body.titel, datum: body.datum, fuer: body.fuer, seiten: body.seiten });
  if (!r.ok) return json({ error: r.error }, 400);
  await recordAudit({ actorEmail: c.me.email, actorName: c.me.name, targetEmail: c.person.email, action: "document.upload", summary: `Nachweis „${r.upload.titel}" abgelegt` }).catch(() => undefined);
  return json({ ok: true, id: `u.${r.upload.id}` });
}
