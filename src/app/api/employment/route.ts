import { NextResponse } from "next/server";
import { listAgreements, paperNote, hasGaps, signsOf } from "@/lib/agreements";
import { anstellungVon, companyInvitesAll, hatUnterschrieben, meldeAngebot } from "@/lib/anstellung";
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
    const [members, invites] = await Promise.all([companyMembers(admin.id), companyInvitesAll()]);
    // Erst die Angaben: beim ersten Lesen nach dem Annehmen entsteht daraus das Angebot, das die Liste gleich zeigt.
    const angaben = new Map<string, Awaited<ReturnType<typeof anstellungVon>>>();
    for (const m of members) angaben.set(m.email, await anstellungVon(admin.id, m.email, invites));
    const list = await listEmployments(admin.id);
    return NextResponse.json({
      role: "lead",
      startNachUnterschrift: Boolean(admin.startNachUnterschrift),
      people: await Promise.all(members.map(async (m) => ({
        email: m.email,
        name: m.name,
        employment: list.find((e) => e.email === m.email.toLowerCase()) || null,
        anstellung: angaben.get(m.email) || null,
        // Für den Schalter „Start erst nach Unterschrift": wen er gerade sperren würde.
        ohneUnterschrift: m.memberRole !== "admin" && m.memberRole !== "client" && m.email.toLowerCase() !== admin.ownerEmail && !(await hatUnterschrieben(admin.id, m.email)),
      }))),
    });
  }
  const company = await companyOfUser(me);
  if (!company) return NextResponse.json({ role: "member", employment: null });
  const mail = me.email.toLowerCase();
  const anstellung = await anstellungVon(company.id, mail);
  // „Bevor es losgeht" (J3): was diese Person noch lesen und unterschreiben soll.
  const vertraege = [];
  for (const a of (await listAgreements(company.id)).filter((x) => x.status === "open" && x.person.email === mail).sort((x, y) => x.createdAt.localeCompare(y.createdAt))) {
    vertraege.push({ id: a.id, title: a.title, papier: Boolean(paperNote(a.title, a.text, a.limited)), luecken: hasGaps(a.text), unterschrieben: (await signsOf(a)).some((s) => s.side === "person") });
  }
  return NextResponse.json({
    role: "member",
    name: me.name,
    employment: await getEmployment(company.id, mail),
    anstellung,
    vertraege,
    // Gilt schon ein unterschriebener oder eingetragener Vertrag?
    fertig: await hatUnterschrieben(company.id, mail),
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
      const e = await signEmployment(company, me, String(body.name || ""), body.image);
      await recordProtocol(company.id, {
        kind: "employment.sign",
        actorEmail: me.email,
        actorName: me.name,
        summary: `${e.signedName} hat den Arbeitsvertrag unterschrieben: ${euro(e.hourlyRate)} je Stunde, ${e.kind}`,
        refType: "employment",
        refId: e.email,
        digest: e.termsDigest,
      });
      await notifyUser({ userEmail: e.byEmail, companyId: company.id, kind: "invite", ref: { type: "employment", id: e.email, email: e.email }, title: `${e.signedName} hat unterschrieben`, body: `Arbeitsvertrag: ${euro(e.hourlyRate)} je Stunde, ${e.kind}. Ab jetzt rechnet der Lohn mit diesem Satz.` }).catch(() => undefined);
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
    if (mode === "manuell") {
      await recordProtocol(company.id, { kind: "employment.manual", actorEmail: me.email, actorName: me.name, summary: `Arbeitsvertrag für ${email} von Hand eingetragen: ${euro(e.hourlyRate)} je Stunde, ${e.kind}`, refType: "employment", refId: email, digest: e.termsDigest });
      await notifyUser({ userEmail: email, companyId: company.id, kind: "wage.change", title: "Dein Vertrag steht in der App", body: `${me.name} hat deinen Papiervertrag eingetragen. Vergleich ihn unter Verdienst. Stimmt etwas nicht, sag es deiner Leitung.` }).catch(() => undefined);
    } else {
      // `quiet`: der Vertrag zum Lesen kommt gleich hinterher (J2), dann reicht eine Mail.
      await meldeAngebot(e, body.quiet !== true);
    }
    return NextResponse.json({ ok: true, employment: e });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Fehler." }, { status: 400 });
  }
}
