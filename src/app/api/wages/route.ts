import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { validMonth } from "@/lib/teamstats";
import { approveWage, getWage, getEmployment, lastMonths, markPaid, PAY_METHOD_LABEL, revokeWage, wageLines, type PayMethod } from "@/lib/wages";

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });

/**
 * Löhne (14.12.2026). GET: die Leitung sieht alle Monatslöhne eines
 * Monats; jede andere Person nur ihre eigenen der letzten sechs Monate
 * und ihren Vertrag. POST (nur Leitung): freigeben, als ausgezahlt
 * vermerken, Freigabe zurücknehmen. Jede Aktion steht im Protokoll.
 */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
  const admin = await adminCompanyOf(me);
  const url = new URL(req.url);
  const scope = url.searchParams.get("scope");

  if (admin && scope !== "mine") {
    const month = validMonth(url.searchParams.get("month")) || lastMonths(1)[0];
    const lines = await wageLines(admin, me, month);
    return NextResponse.json({ role: "lead", month, months: lastMonths(12), lines });
  }

  const months = lastMonths(6);
  const mine = [];
  for (const m of months) {
    const [line] = await wageLines(company, me, m, me.email);
    if (line) mine.push({ ...line, employment: undefined });
  }
  const employment = await getEmployment(company.id, me.email);
  return NextResponse.json({ role: "member", months, lines: mine, employment, companyName: company.name });
}

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Nur die Leitung gibt Löhne frei." }, { status: 403 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const month = validMonth(typeof body.month === "string" ? body.month : null);
  const email = typeof body.email === "string" ? body.email.toLowerCase() : "";
  if (!month || !email) return NextResponse.json({ error: "Monat und Person fehlen." }, { status: 400 });
  // Die Person muss zur Firma gehören (nie einer Adresse aus dem Body glauben).
  const members = await companyMembers(company.id);
  const inCompany = email === company.ownerEmail.toLowerCase() || members.some((m) => m.email.toLowerCase() === email);
  if (!inCompany) return NextResponse.json({ error: "Diese Person gehört nicht zur Firma." }, { status: 403 });

  try {
    if (body.action === "approve") {
      const rec = await approveWage(company, me, me, month, email);
      await recordProtocol(company.id, {
        kind: "wage.approve",
        actorEmail: me.email,
        actorName: me.name,
        summary: `Lohn ${month} für ${rec.name} freigegeben: ${euro(rec.amount)} brutto aus ${rec.shifts} Schichten`,
        refType: "wage",
        refId: `${month}:${email}`,
        digest: rec.proofDigest,
      });
      await notifyUser({ userEmail: email, companyId: company.id, kind: "time.decision", title: "Dein Lohn ist freigegeben", body: `${euro(rec.amount)} brutto für ${month}. Du siehst ihn unter Einstellungen, Einkünfte.` }).catch(() => undefined);
      return NextResponse.json({ ok: true, record: rec });
    }
    if (body.action === "pay") {
      const method = (["ueberweisung", "bar", "lohnbuero"] as const).includes(body.method as PayMethod) ? (body.method as PayMethod) : "ueberweisung";
      // Ausgezahlt ohne vorherige Freigabe: beides in einem Schritt (Stefan, 15.12.2026).
      if (!(await getWage(company.id, month, email))) {
        const ok = await approveWage(company, me, me, month, email);
        await recordProtocol(company.id, {
          kind: "wage.approve",
          actorEmail: me.email,
          actorName: me.name,
          summary: `Lohn ${month} für ${ok.name} mit der Auszahlung freigegeben: ${euro(ok.amount)} brutto aus ${ok.shifts} Schichten`,
          refType: "wage",
          refId: `${month}:${email}`,
          digest: ok.proofDigest,
        });
      }
      const rec = await markPaid(company, me, month, email, {
        method,
        reference: typeof body.reference === "string" ? body.reference : undefined,
        paidOn: typeof body.paidOn === "string" ? body.paidOn : undefined,
      });
      await recordProtocol(company.id, {
        kind: "wage.paid",
        actorEmail: me.email,
        actorName: me.name,
        summary: `Lohn ${month} an ${rec.name} ausgezahlt: ${euro(rec.amount)}, ${PAY_METHOD_LABEL[method]}${rec.reference ? `, ${rec.reference}` : ""}`,
        refType: "wage",
        refId: `${month}:${email}`,
        digest: rec.proofDigest,
      });
      // Ohne Betrag: die Nachricht steht auch auf dem Sperrbildschirm.
      await notifyUser({ userEmail: email, companyId: company.id, kind: "wage.paid", title: "Dein Lohn ist da", body: `${monthName(month)}, ${PAY_METHOD_LABEL[method]}. Den Betrag siehst du unter Verdienst.`, mail: true }).catch(() => undefined);
      return NextResponse.json({ ok: true, record: rec });
    }
    if (body.action === "revoke") {
      await revokeWage(company, month, email);
      await recordProtocol(company.id, {
        kind: "wage.revoke",
        actorEmail: me.email,
        actorName: me.name,
        summary: `Freigabe des Lohns ${month} für ${email} zurückgenommen`,
        refType: "wage",
        refId: `${month}:${email}`,
      });
      return NextResponse.json({ ok: true });
    }
    return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Fehler." }, { status: 400 });
  }
}
