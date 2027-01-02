import { NextResponse } from "next/server";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { validMonth } from "@/lib/teamstats";
import { approveWage, getWage, getEmployment, lastMonths, markPaid, PAY_METHOD_LABEL, revokeWage, wageLines, type PayMethod, type WageLine } from "@/lib/wages";
import { answerAsk, closeAsk, getAsk, listAsks, PAY_DUE_DAY, PayAskError, payView, putAsk } from "@/lib/wage-pay";
import { selfOnly } from "@/lib/self-view";
import { ownCase } from "@/lib/wage-terms";
import type { Company, StoredUser } from "@/lib/types";

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });

/**
 * Löhne (14.12.2026). GET: die Leitung sieht alle Monatslöhne eines
 * Monats; jede andere Person nur ihre eigenen der letzten sechs Monate
 * und ihren Vertrag (`scope=mine` oder `mine=1`: auch die Leitung nur sich). POST (nur Leitung): freigeben, als ausgezahlt
 * vermerken (einzeln `pay`, alle `payAll`), Freigabe zurücknehmen, eine Anfrage beantworten (`answer`). Jede Aktion steht im Protokoll.
 * POST `ask` (jede Person, nur für sich): nachfragen, wenn ein fälliger Lohn noch nicht als ausgezahlt vermerkt ist.
 * Jede Zeile trägt `pay` (lib/wage-pay.ts): offen, fällig, ausgezahlt, mit Zahltag und Anfrage.
 */
async function withPay(companyId: string, lines: WageLine[], month?: string) {
  const asks = month ? await listAsks(companyId, month).catch(() => []) : [];
  return Promise.all(lines.map(async (l) => {
    const ask = month ? asks.find((a) => a.email === l.email.toLowerCase()) : await getAsk(companyId, l.month, l.email).catch(() => null);
    return { ...l, pay: payView(l, undefined, ask) };
  }));
}

async function leadsOf(company: Company): Promise<string[]> {
  const admins = (await companyMembers(company.id).catch(() => [])).filter((m) => m.memberRole === "admin").map((m) => m.email.toLowerCase());
  return [...new Set([company.ownerEmail.toLowerCase(), ...admins])];
}

/** Eine Person als ausgezahlt vermerken: freigeben, falls nötig, vermerken, Protokoll, Nachricht ohne Betrag. */
async function payOne(company: Company, me: StoredUser, month: string, email: string, method: PayMethod, extra: { reference?: string; paidOn?: string } = {}) {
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
  const rec = await markPaid(company, me, month, email, { method, ...extra });
  await recordProtocol(company.id, {
    kind: "wage.paid",
    actorEmail: me.email,
    actorName: me.name,
    summary: `Lohn ${month} an ${rec.name} ausgezahlt: ${euro(rec.amount)}, ${PAY_METHOD_LABEL[method]}${rec.reference ? `, ${rec.reference}` : ""}`,
    refType: "wage",
    refId: `${month}:${email}`,
    digest: rec.proofDigest,
  });
  await closeAsk(company.id, month, email).catch(() => undefined);
  // Ohne Betrag: die Nachricht steht auch auf dem Sperrbildschirm.
  await notifyUser({ userEmail: email, companyId: company.id, kind: "wage.paid", title: "Dein Lohn ist da", body: `${monthName(month)}, ${PAY_METHOD_LABEL[method]}. Den Betrag siehst du unter Verdienst.`, mail: true }).catch(() => undefined);
  return rec;
}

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

  if (admin && scope !== "mine" && !selfOnly(url)) {
    const month = validMonth(url.searchParams.get("month")) || lastMonths(1)[0];
    const lines = await withPay(admin.id, await wageLines(admin, me, month), month);
    return NextResponse.json({ role: "lead", month, months: lastMonths(12), lines, dueDay: PAY_DUE_DAY });
  }

  const months = lastMonths(6);
  const mine: WageLine[] = [];
  for (const m of months) {
    const [line] = await wageLines(company, me, m, me.email);
    if (line) mine.push({ ...line, employment: undefined });
  }
  const employment = await getEmployment(company.id, me.email);
  return NextResponse.json({ role: "member", months, lines: await withPay(company.id, mine), employment, companyName: company.name, dueDay: PAY_DUE_DAY });
}

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const month = validMonth(typeof body.month === "string" ? body.month : null);

  // Nachfragen darf jede Person im Team, aber nur für sich selbst und nur, wenn der Lohn fällig ist.
  if (body.action === "ask") {
    const own = await companyOfUser(me);
    if (!own) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
    if (me.memberRole === "client") return NextResponse.json({ error: "Das gibt es nur für das Team." }, { status: 403 });
    if (me.email.toLowerCase() === own.ownerEmail.toLowerCase()) return NextResponse.json({ error: "Als Inhaber zahlst du den Lohn selbst aus." }, { status: 400 });
    if (!month) return NextResponse.json({ error: "Monat fehlt." }, { status: 400 });
    const [line] = await wageLines(own, me, month, me.email);
    const view = line ? payView(line) : null;
    if (!view || view.state === "offen" || view.state === "ohne-vertrag") return NextResponse.json({ error: "Der Lohn für diesen Monat ist noch nicht fällig." }, { status: 409 });
    if (view.state === "ausgezahlt") return NextResponse.json({ error: "Dieser Lohn ist schon als ausgezahlt vermerkt. Fehlt er trotzdem, melde es unter „Ist dein Lohn da?“." }, { status: 409 });
    try {
      const ask = await putAsk(own.id, me, month, typeof body.text === "string" ? body.text : "");
      await recordProtocol(own.id, { kind: "wage.receipt", actorEmail: me.email, actorName: me.name, summary: `${me.name} fragt nach dem Lohn ${month}${view.late ? " (Zahltag vorbei)" : ""}`, refType: "wage", refId: `${month}:${me.email.toLowerCase()}` });
      // Ohne Betrag und ohne den Wortlaut: die Nachricht steht auch auf dem Sperrbildschirm.
      for (const to of await leadsOf(own)) {
        if (to !== me.email.toLowerCase()) await notifyUser({ userEmail: to, companyId: own.id, kind: "wage.change", title: `${me.name} fragt nach dem Lohn`, body: `${monthName(month)} ist noch nicht als ausgezahlt vermerkt. Ansehen unter Löhne.` }).catch(() => undefined);
      }
      return NextResponse.json({ ok: true, ask, pay: payView(line, undefined, ask) });
    } catch (e) {
      if (e instanceof PayAskError) return NextResponse.json({ error: e.message }, { status: e.status });
      throw e;
    }
  }

  const company = await adminCompanyOf(me);
  if (!company) return NextResponse.json({ error: "Nur die Leitung gibt Löhne frei." }, { status: 403 });

  // Alle fälligen Löhne eines Monats auf einmal als ausgezahlt vermerken (Stefan, 02.01.2027: „Löhne gezahlt").
  if (body.action === "payAll") {
    if (!month) return NextResponse.json({ error: "Monat fehlt." }, { status: 400 });
    const method = (["ueberweisung", "bar", "lohnbuero"] as const).includes(body.method as PayMethod) ? (body.method as PayMethod) : "ueberweisung";
    const lines = await wageLines(company, me, month);
    const paid: string[] = [], skipped: { name: string; why: string }[] = [];
    for (const l of lines) {
      if (l.status === "ausgezahlt") continue;
      if (l.status === "ohne-vertrag") { if (l.shifts + l.shiftsOpen > 0) skipped.push({ name: l.name, why: "Ohne Stundensatz" }); continue; }
      if (l.shifts === 0) { if (l.shiftsOpen > 0) skipped.push({ name: l.name, why: "Zeiten noch nicht freigegeben" }); continue; }
      if (ownCase(company, me.email, l.email)) { skipped.push({ name: l.name, why: "Eigener Lohn" }); continue; }
      try { await payOne(company, me, month, l.email.toLowerCase(), method); paid.push(l.name); }
      catch (e) { skipped.push({ name: l.name, why: e instanceof Error ? e.message : "Fehler" }); }
    }
    return NextResponse.json({ ok: true, paid: paid.length, names: paid, skipped });
  }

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
      const rec = await payOne(company, me, month, email, method, {
        reference: typeof body.reference === "string" ? body.reference : undefined,
        paidOn: typeof body.paidOn === "string" ? body.paidOn : undefined,
      });
      return NextResponse.json({ ok: true, record: rec });
    }
    if (body.action === "answer") {
      const ask = await answerAsk(company.id, month, email, me, typeof body.text === "string" ? body.text : "");
      await notifyUser({ userEmail: email, companyId: company.id, kind: "wage.paid", title: "Antwort zu deinem Lohn", body: `${me.name} hat auf deine Anfrage zu ${monthName(month)} geantwortet. Ansehen unter Verdienst.` }).catch(() => undefined);
      return NextResponse.json({ ok: true, ask });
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
