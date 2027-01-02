import { NextResponse } from "next/server";
import { acceptAmendment, declineAmendment, proposeAmendment, withdrawAmendment, type Amendment } from "@/lib/amendments";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { answerFix, explainShift, protectionFor } from "@/lib/protection";
import { recordProtocol, sealOf, type ProtocolKind } from "@/lib/protocol";
import { selfOnly } from "@/lib/self-view";
import { currentUser } from "@/lib/session";
import type { Company } from "@/lib/types";
import { confirmPaid } from "@/lib/wages";

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const dayDe = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" });

/**
 * Lohn und Zeiten geschützt (16.12.2026). GET: was gilt, was wartet, was die
 * Prüfung bemerkt hat, was im Protokoll steht. Jede Person sieht nur sich,
 * die Leitung ihre Firma. POST: Vertragsänderung vorschlagen (Leitung),
 * zustimmen oder ablehnen (nur die Person selbst), zurückziehen (Leitung),
 * einen Hinweis zur eigenen Schicht erklären, einer Korrektur zustimmen oder
 * widersprechen, den Eingang des Lohns bestätigen oder melden, dass er fehlt.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  // Mitarbeitersicht (`?mine=1`): auch die Leitung bekommt nur ihre eigene Seite, keine Verträge und Zeiten des Teams.
  const leads = !!(await adminCompanyOf(me)), self = selfOnly(req);
  return NextResponse.json(await protectionFor(company, me, leads && !self, leads && self));
}

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
async function notifyLeads(company: Company, from: string, title: string, body: string) {
  const admins = (await companyMembers(company.id).catch(() => [])).filter((m) => m.memberRole === "admin").map((m) => m.email.toLowerCase());
  for (const to of new Set([company.ownerEmail.toLowerCase(), ...admins])) {
    if (to !== from.toLowerCase()) await notifyUser({ userEmail: to, companyId: company.id, kind: "wage.change", title, body }).catch(() => undefined);
  }
}

const KIND: Record<string, ProtocolKind> = { propose: "employment.change", accept: "employment.change.accept", decline: "employment.change.decline", withdraw: "employment.change.withdraw" };

export async function POST(req: Request) {
  const session = await currentUser();
  const me = session ? await findUser(session.email) : null;
  if (!me) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const s = (v: unknown) => (typeof v === "string" ? v : "");
  const num = (v: unknown) => Number(String(v ?? "").replace(",", "."));
  const action = s(b.action);
  try {
    if (action === "explain") {
      await explainShift(company, me, s(b.shiftId), s(b.text));
      return NextResponse.json({ ok: true });
    }
    if (action === "fix") {
      const f = await answerFix(company, me, s(b.shiftId), b.ok === true, s(b.text));
      if (!f.answer!.ok) await notifyLeads(company, me.email, `${me.name} widerspricht einer Korrektur`, `${f.label || "Schicht"} vom ${dayDe(f.after.startAt.slice(0, 10))}: ${f.answer!.text}`);
      return NextResponse.json({ ok: true });
    }
    if (action === "receipt") {
      const month = /^\d{4}-\d{2}$/.test(s(b.month)) ? s(b.month) : "";
      if (!month) return NextResponse.json({ error: "Monat fehlt." }, { status: 400 });
      const r = await confirmPaid(company.id, month, me.email, b.ok === true, s(b.text));
      const entry = await recordProtocol(company.id, { kind: "wage.receipt", actorEmail: me.email, actorName: me.name, summary: r.receipt!.ok ? `${me.name} hat den Lohn ${month} erhalten` : `${me.name} meldet: Lohn ${month} ist nicht angekommen${r.receipt!.text ? `. ${r.receipt!.text}` : ""}`, refType: "wage", refId: `${month}:${me.email.toLowerCase()}`, digest: r.proofDigest });
      if (!r.receipt!.ok) await notifyLeads(company, me.email, `${me.name}: Lohn nicht angekommen`, `${monthName(month)} ist als ausgezahlt vermerkt. Bitte prüfe die Überweisung.`);
      return NextResponse.json({ ok: true, ...sealOf(entry) });
    }
    let a: Amendment;
    if (action === "propose" || action === "withdraw") {
      const lead = await adminCompanyOf(me);
      if (!lead) return NextResponse.json({ error: "Nur die Leitung schlägt Vertragsänderungen vor." }, { status: 403 });
      const week = b.hoursPerWeek === undefined || b.hoursPerWeek === "" || b.hoursPerWeek === null ? undefined : num(b.hoursPerWeek);
      a = action === "withdraw"
        ? await withdrawAmendment(lead, s(b.id))
        : await proposeAmendment(lead, me, { email: s(b.email), hourlyRate: num(b.hourlyRate), kind: s(b.kind) || undefined, hoursPerWeek: week && week > 0 && week <= 60 ? week : undefined, from: s(b.from), reason: s(b.reason) });
    } else if (action === "accept") a = await acceptAmendment(company, me, s(b.id), s(b.name));
    else if (action === "decline") a = await declineAmendment(company, me, s(b.id), s(b.comment));
    else return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });

    const terms = `${euro(a.before.hourlyRate)} auf ${euro(a.after.hourlyRate)} ab ${dayDe(a.from)}`;
    const said = {
      propose: `Vertragsänderung für ${a.name} vorgeschlagen: Stundenlohn von ${terms}. Grund: ${a.reason}`,
      accept: `${a.signedName} hat der Vertragsänderung zugestimmt: Stundenlohn von ${terms}`,
      decline: `${a.name} hat die Vertragsänderung abgelehnt, der bisherige Vertrag gilt weiter${a.comment ? `. Antwort: ${a.comment}` : ""}`,
      withdraw: `Vorgeschlagene Vertragsänderung für ${a.name} zurückgezogen`,
    }[action];
    const entry = await recordProtocol(company.id, { kind: KIND[action], actorEmail: me.email, actorName: me.name, summary: said, refType: "employment", refId: a.email, digest: a.termsDigest });
    // Ohne Betrag: die Nachricht steht auch auf dem Sperrbildschirm.
    const note = {
      propose: { to: a.email, title: "Änderung an deinem Vertrag", body: `${a.byName} schlägt dir etwas vor. Es gilt erst, wenn du zustimmst. Ansehen unter Verdienst.`, mail: true },
      accept: { to: a.byEmail, title: `${a.name} hat zugestimmt`, body: `Die Vertragsänderung gilt ab ${dayDe(a.from)}.`, mail: false },
      decline: { to: a.byEmail, title: `${a.name} hat abgelehnt`, body: "Der bisherige Vertrag gilt unverändert weiter.", mail: false },
      withdraw: { to: a.email, title: "Vertragsänderung zurückgezogen", body: "Dein Vertrag bleibt, wie er ist.", mail: false },
    }[action];
    await notifyUser({ userEmail: note.to, companyId: company.id, kind: "wage.change", title: note.title, body: note.body, ...(note.mail ? { mail: true } : {}) }).catch(() => undefined);
    return NextResponse.json({ ok: true, change: a, ...sealOf(entry) });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Das hat nicht geklappt." }, { status: 400 });
  }
}
