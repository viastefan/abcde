import { NextResponse } from "next/server";
import { anstellungVon, companyInvitesAll, hatUnterschrieben } from "@/lib/anstellung";
import { findUser } from "@/lib/auth";
import { adminCompanyOf, companyMembers, companyOfUser, mergeCompany } from "@/lib/company";
import { notifyUser } from "@/lib/notify";
import { recordProtocol } from "@/lib/protocol";
import { currentUser } from "@/lib/session";
import { OWN_CASE_TEXT, ownCase } from "@/lib/wage-terms";
import { getEmployment, listEmployments, saveEmployment, signEmployment } from "@/lib/wages";

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });

/**
 * Arbeitsverträge (14.12.2026). Die Leitung legt Stundenlohn und Art an:
 * entweder als Angebot, das die Person in der App unterschreibt, oder
 * von Hand eingetragen (Papiervertrag liegt vor). Erst dann rechnet der
 * Lohn mit diesem Satz. Unterschreiben kann nur die Person selbst.
 */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const admin = await adminCompanyOf(me);
  if (admin) {
    const members = await companyMembers(admin.id);
    const [list, invites] = await Promise.all([listEmployments(admin.id), companyInvitesAll()]);
    return NextResponse.json({
      role: "lead",
      startNachUnterschrift: Boolean(admin.startNachUnterschrift),
      people: await Promise.all(members.map(async (m) => ({
        email: m.email,
        name: m.name,
        employment: list.find((e) => e.email === m.email.toLowerCase()) || null,
        anstellung: await anstellungVon(admin.id, m.email, invites),
        // Für den Schalter „Start erst nach Unterschrift": wen er gerade sperren würde.
        ohneUnterschrift: m.memberRole !== "admin" && m.memberRole !== "client" && m.email.toLowerCase() !== admin.ownerEmail && !(await hatUnterschrieben(admin.id, m.email)),
      }))),
    });
  }
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ role: "member", employment: null });
  return NextResponse.json({
    role: "member",
    employment: await getEmployment(company.id, me.email),
    anstellung: await anstellungVon(company.id, me.email),
    startNachUnterschrift: Boolean(company.startNachUnterschrift),
    companyName: company.name,
  });
}

export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  try {
    if (body.action === "sign") {
      const company = await companyOfUser(me);
      if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 400 });
      const e = await signEmployment(company, me, String(body.name || ""));
      await recordProtocol(company.id, {
        kind: "employment.sign",
        actorEmail: me.email,
        actorName: me.name,
        summary: `${e.signedName} hat den Arbeitsvertrag unterschrieben: ${euro(e.hourlyRate)} je Stunde, ${e.kind}`,
        refType: "employment",
        refId: e.email,
        digest: e.termsDigest,
      });
      await notifyUser({ userEmail: e.byEmail, companyId: company.id, kind: "invite", title: `${e.signedName} hat unterschrieben`, body: `Arbeitsvertrag: ${euro(e.hourlyRate)} je Stunde, ${e.kind}. Ab jetzt rechnet der Lohn mit diesem Satz.` }).catch(() => undefined);
      return NextResponse.json({ ok: true, employment: e });
    }

    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Nur die Leitung legt Verträge an." }, { status: 403 });
    // J4: Schalter „Start erst nach Unterschrift" (Prüfung: lib/anstellung `startSperre`).
    if (body.action === "startRule") {
      const on = body.startNachUnterschrift === true;
      await mergeCompany(company, { ...company, startNachUnterschrift: on });
      await recordProtocol(company.id, { kind: "log", actorEmail: me.email, actorName: me.name, summary: `Start erst nach Unterschrift ${on ? "eingeschaltet" : "ausgeschaltet"}`, refType: "employment" });
      return NextResponse.json({ ok: true, startNachUnterschrift: on });
    }
    const email = typeof body.email === "string" ? body.email.toLowerCase() : "";
    const members = await companyMembers(company.id);
    if (!members.some((m) => m.email.toLowerCase() === email)) return NextResponse.json({ error: "Diese Person gehört nicht zur Firma." }, { status: 403 });
    if (ownCase(company, me.email, email)) return NextResponse.json({ error: OWN_CASE_TEXT }, { status: 403 });
    const rate = Number(String(body.hourlyRate ?? "").replace(",", "."));
    if (!Number.isFinite(rate) || rate <= 0 || rate > 500) return NextResponse.json({ error: "Bitte einen Stundenlohn zwischen 0 und 500 € angeben." }, { status: 400 });
    const hpw = body.hoursPerWeek === undefined || body.hoursPerWeek === "" ? undefined : Number(body.hoursPerWeek);
    const startDate = typeof body.startDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(body.startDate) ? body.startDate : undefined;
    const mode = body.mode === "manuell" ? "manuell" : "angebot";
    const e = await saveEmployment(company, me, {
      email,
      hourlyRate: rate,
      kind: String(body.kind || ""),
      hoursPerWeek: hpw !== undefined && Number.isFinite(hpw) && hpw > 0 && hpw <= 60 ? hpw : undefined,
      startDate,
      note: typeof body.note === "string" ? body.note : undefined,
      mode,
    });
    await recordProtocol(company.id, {
      kind: mode === "manuell" ? "employment.manual" : "employment.offer",
      actorEmail: me.email,
      actorName: me.name,
      summary:
        mode === "manuell"
          ? `Arbeitsvertrag für ${email} von Hand eingetragen: ${euro(e.hourlyRate)} je Stunde, ${e.kind}`
          : `Arbeitsvertrag an ${email} zum Unterschreiben gesendet: ${euro(e.hourlyRate)} je Stunde, ${e.kind}`,
      refType: "employment",
      refId: email,
      digest: e.termsDigest,
    });
    if (mode !== "manuell") {
      await notifyUser({ userEmail: email, companyId: company.id, kind: "invite", title: "Dein Arbeitsvertrag wartet", body: `${euro(e.hourlyRate)} je Stunde, ${e.kind}. Lesen und unterschreiben unter Einstellungen, Einkünfte.`, mail: true }).catch(() => undefined);
    }
    if (mode === "manuell" && email !== me.email.toLowerCase()) {
      await notifyUser({ userEmail: email, companyId: company.id, kind: "wage.change", title: "Dein Vertrag steht in der App", body: `${me.name} hat deinen Papiervertrag eingetragen. Vergleich ihn unter Verdienst. Stimmt etwas nicht, sag es deiner Leitung.` }).catch(() => undefined);
    }
    return NextResponse.json({ ok: true, employment: e });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Fehler." }, { status: 400 });
  }
}
