import { gemerkterGutschein } from "@/lib/gutschein";
import { MARKET_ON } from "@/lib/market-switch";
import { sitePrecise, startRuleOf } from "@/lib/startgate";
import { healSites } from "@/lib/sitelink";
import { getSite, NEW_SITE_COLOR, renameSite, upsertSite } from "@/lib/sites";
import { cleanRegion } from "@/lib/region";
import { regionOf } from "@/lib/region-server";
import { tarifIdOf, tarifVon } from "@/lib/tarif";
import { readChurn, recordChurn, churnLabel } from "@/lib/churn";
import { becomeOwner, endWorkplace } from "@/lib/employers";
import { rememberFormer } from "@/lib/former";
import { isClientOf, ownSites } from "@/lib/client-gate";
import { randomUUID } from "crypto";
import { billingOn, cancelPlan } from "@/lib/billing";
import { NextResponse } from "next/server";
import { appBaseUrl } from "@/lib/appurl";
import { recordAudit } from "@/lib/audit";
import { createSessionToken, findUser, saveUser, sessionCookieHeader } from "@/lib/auth";
import { companyByInviteCode, companyMembers, findMember, companyOfOwner, companyOfUser, createCompany, joinCompany, saveCompanyProfile, adminCompanyOf, mergeCompany, markRemoved, wasRemoved } from "@/lib/company";
import { revokeTokensOf } from "@/lib/connectors";
import { issueInviteCode, joinByMailCode } from "@/lib/invite-code";
import { createInvite, inviteByToken, listCompanyInvites, markInviteSent, renewInvite, revokeInvite, pendingInvitesFor, revokeOpenInvitesTo } from "@/lib/invites";
import { mailConfigured } from "@/lib/mailqueue";
import { sendInviteLinkMail } from "@/lib/mail";
import { notifyUser } from "@/lib/notify";
import { clientIp, rateLimitOk } from "@/lib/ratelimit";
import { healDemoMember } from "@/lib/demo";
import { currentUser } from "@/lib/session";
import { endMemberPlan, endSite, memberImpact, siteImpact, type EndPlan } from "@/lib/offboard";
import { listJson, putJson } from "@/lib/store";
import { inviteStatus, warDa, DEFAULT_SITE_RADIUS_M, type Company, type JobSite } from "@/lib/types";
import { dropLeadEverywhere, setSiteLead, withoutLeads } from "@/lib/site-leads";
import { saveGameSettings } from "@/lib/game";

const companyPath = (id: string) => `tmax/companies/${id}.json`;

function cleanCoord(value: unknown, min: number, max: number): number | undefined {
  const n = typeof value === "string" ? Number(value.replace(",", ".")) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? n : undefined;
}
function cleanRadius(value: unknown): number {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n >= 25 && n <= 5000
    ? Math.round(n)
    : DEFAULT_SITE_RADIUS_M;
}

function cleanText(value: unknown, max: number): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, max) : undefined;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Punkte und Belohnungen sind in einer neuen Firma aus, bis die Leitung sie einschaltet (Stefan, 02.01.2027: „anfangs
 * entscheidet der Admin, ob sie an sind"). Bestehende Firmen und Beispiel-Firmen bleiben, wie sie sind. Scheitert das
 * Schreiben, entsteht die Firma trotzdem.
 */
const rewardsStartOff = (companyId: string) => saveGameSettings(companyId, { enabled: false }).then(() => undefined).catch(() => undefined);

/** Anzeige-Adresse eines Objekts aus den strukturierten Teilen:
    „Straße 12, 84028 Ort" — EINE Form für Anzeige, Karten und Links. */
function composeAddress(parts: { street?: string; zip?: string; city?: string }): string | undefined {
  const line2 = [parts.zip, parts.city].filter(Boolean).join(" ");
  const full = [parts.street, line2].filter(Boolean).join(", ");
  return full || undefined;
}

/**
 * Firmenbereich lesen: meine Firma (Admin: eigene, Mitarbeiter:
 * beigetretene) + Mitglieder + meine Rolle darin.
 */
export async function GET() {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  let me = await findUser(user.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  let found = await companyOfUser(me);
  // Demo: ein Beispiel-Mitarbeiter ohne Firma gehört zurück in die Firma seines Raums (lib/demo, healDemoMember).
  if (!found && user.demo && me.role !== "lead") {
    me = await healDemoMember(me).catch(() => me!);
    found = await companyOfUser(me);
  }
  // Früher angelegte Objekte nachtragen, die nur als Datensatz da sind.
  const company = found && !found.sites?.length ? await healSites(found).catch(() => found) : found;
  if (!company) {
    // Noch ohne Firma: offene Einladungen an dieses Konto gleich mitgeben —
    // die Home bietet sie mit einem Tipp an (kein Code, kein Mail-Umweg).
    const pendingInvites = await pendingInvitesFor(me.email);
    return NextResponse.json({ company: null, members: [], isOwner: false, pendingInvites, freelance: MARKET_ON && me.freelance === true, market: MARKET_ON });
  }
  const members = await companyMembers(company.id);
  const owner = await findUser(company.ownerEmail);
  const isOwner = company.ownerEmail === user.email.toLowerCase();
  // Einladungslinks sieht nur der Inhaber (Admin) — inkl. Zustand und Nutzung.
  const invites = isOwner
    ? (await listCompanyInvites(company.id)).map((i) => ({
        token: i.token,
        role: i.role,
        createdAt: i.createdAt,
        expiresAt: i.expiresAt,
        revokedAt: i.revokedAt,
        status: inviteStatus(i),
        usedBy: i.usedBy,
        invitedEmail: i.invitedEmail,
        // Angenommen = die eingeladene Adresse ist über diesen Link beigetreten.
        accepted: Boolean(i.invitedEmail && i.usedBy.some((u) => u.email === i.invitedEmail)),
        lastSentAt: i.lastSentAt,
        mailSent: i.mailSent,
      }))
    : [];
  // Datensparsam (13.12.2026): Einladungscode und Kunden-Adressen sieht
  // nur, wer die Firma führt — nie ein Mitarbeiter oder Kunde.
  const leads = isOwner || (await adminCompanyOf(me))?.id === company.id;
  // Auftraggeber sehen nur die eigenen Objekte und als Kontakt die Inhaberin, nie das Team oder Objekte anderer Kunden.
  const client = isClientOf(me, company);
  const mine = me.email.toLowerCase();
  return NextResponse.json({
    company: {
      id: company.id,
      name: company.name,
      inviteCode: leads ? company.inviteCode : "",
      ownerEmail: company.ownerEmail,
      // Ein Objekt ohne genauen Punkt (nur der Ort) gibt keine Koordinaten heraus: sonst rechnen die Apps
      // die Entfernung zur Ortsmitte (lib/startgate). `needsPin` sagt der Leitung, dass der Punkt fehlt.
      sites: (leads ? company.sites || [] : (client ? ownSites(me, company.sites).map(withoutLeads) : company.sites || []).map(({ clientEmail: _c, ...rest }) => rest)).map((s) =>
        sitePrecise(s) ? s : { ...s, lat: 0, lng: 0, ...((s.lat || s.lng || s.city || s.address) ? { needsPin: true } : {}) },
      ),
      // Wo eine Schicht starten darf: "objekt", "km" (bis 1 km) oder "frei".
      startRule: startRuleOf(company),
      startFree: company.startFree === true,
      startLimitKm: 1,
      industry: company.industry,
      // Standort beim Schichtstart (Stefan, 22.12.2026): Regel der Firma und ob sie für mich gilt.
      // Pflicht nur für Angestellte; wer die Firma führt und Beispiel-Firmen bleiben frei.
      locationRequired: company.locationRequired !== false,
      mustLocate: company.locationRequired !== false && !company.demo && !leads,
      tarif: tarifIdOf(company),
      // Der Tarif der Firma gilt für alle im Team. Das Feld bleibt, weil die Apps es lesen.
      meinTarif: tarifIdOf(company),
      tarifVon: tarifVon(me, company),
      tarifSeit: company.tarifSeit,
      ultraJemals: company.ultraJemals,
      ultraRabattProzent: company.ultraRabattProzent,
      cancelledAt: company.cancelledAt,
      cancelEffectiveAt: company.cancelEffectiveAt,
      // Gekündigtes Abo: bis dahin gilt der bezahlte Tarif noch. Die Apps zeigen das Datum und bieten „Kündigung zurücknehmen" an.
      ...(isOwner && company.billing?.endsAt ? { planEndsAt: company.billing.endsAt } : {}),
      teamSize: company.teamSize,
      logoUrl: company.logoUrl,
      region: regionOf(company),
    },
    invites,
    // Ehrlich: Ohne Resend-Schlüssel geht keine Mail raus — die
    // Oberfläche zeigt dann den Link zum Kopieren statt „verschickt".
    mailReady: isOwner ? mailConfigured() : undefined,
    isOwner,
    myMemberRole: me.memberRole || "worker",
    clientEmails: leads ? company.clientEmails || [] : [],
    members: [
      ...(owner
        ? [{ name: owner.name, email: owner.email, role: owner.role, memberRole: "admin" as const, avatarUrl: owner.avatarUrl, ...(leads ? { source: owner.source } : {}) }]
        : []),
      ...members.filter((m) => !client || m.email.toLowerCase() === mine).map((m) => ({
        name: m.name,
        email: m.email,
        role: m.role,
        memberRole: m.memberRole || "worker",
        avatarUrl: m.avatarUrl,
        // Woher jemand kam (Verweis, Kampagne), geht nur die Leitung etwas an.
        ...(leads ? { source: m.source } : {}),
        // Zugangs-Stand sieht nur, wer die Firma führt: „ausstehend", bis sich die Person zum ersten Mal per E-Mail-Code
        // angemeldet hat. Auch weitere Admins, sonst standen dort Eingeladene als fertige Mitglieder (31.12.2026).
        ...(leads
          ? {
              accessState: warDa(m) ? ("aktiv" as const) : ("ausstehend" as const),
            }
          : {}),
      })),
    ],
  });
}

/**
 * Aktionen: create (Admin legt Firma an) · join (per Code beitreten) ·
 * invite (Admin lädt per E-Mail ein — ehrlich: mailSent=false, solange
 * kein RESEND_API_KEY gesetzt ist).
 */
export async function POST(req: Request) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const me = await findUser(user.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });

  if (action === "create") {
    const name = cleanText(body.name, 80);
    if (!name) return NextResponse.json({ error: "Bitte einen Firmennamen angeben." }, { status: 400 });
    // Als Mitarbeiter angemeldet und jetzt selbst Chef (Stefan, 16.12.2026): „keep"
    // behält die Stelle daneben, „leave" beendet sie und braucht ein getipptes Wort.
    if (user.role !== "lead") {
      if (user.demo) return NextResponse.json({ error: "In der Demo geht das nicht." }, { status: 403 });
      const now = await companyOfUser(me);
      const mode = body.mode === "leave" ? "leave" : body.mode === "keep" ? "keep" : null;
      if (now && !mode) return NextResponse.json({ error: `Du arbeitest bei „${now.name}“. Soll die Stelle bleiben?`, reason: "mode" }, { status: 409 });
      if (await companyOfOwner(me.email)) return NextResponse.json({ error: "Du hast schon eine eigene Firma. Wähle sie unter Arbeitgeber." }, { status: 409 });
      if (now && (await listJson<{ status: string }>(`tmax/shifts/${encodeURIComponent(me.email.toLowerCase())}/`)).some((s) => s.status === "running" || s.status === "paused")) {
        return NextResponse.json({ error: "Deine Schicht läuft noch. Beende sie zuerst." }, { status: 409 });
      }
      if (now && mode === "leave" && !["LÖSCHEN", "DELETE", "USUŃ", "УДАЛИТЬ", "حذف", "FSHI"].includes(String(body.confirm || "").trim().toUpperCase())) {
        return NextResponse.json({ error: "Tippe zur Bestätigung LÖSCHEN ein." }, { status: 400 });
      }
      if (now && mode === "leave") await rememberFormer(now.id, me, "ausgetreten");
      const next = becomeOwner(me, now?.id || null, mode !== "leave");
      await saveUser(next);
      const own = await createCompany(next, name, { gutschein: await gemerkterGutschein(next) });
      await rewardsStartOff(own.id);
      if (now && mode === "leave") {
        await recordAudit({ actorEmail: user.email, actorName: user.name, targetEmail: now.ownerEmail, companyId: now.id, action: "company.leave", summary: `${user.name} ist aus der Firma „${now.name}" ausgetreten. Die Zeiten bleiben dokumentiert.` });
        await notifyUser({ userEmail: now.ownerEmail, companyId: now.id, kind: "invite", title: "Mitglied ausgetreten", body: `${user.name} hat „${now.name}" verlassen. Alle Zeiten der Person bleiben im Protokoll erhalten.` });
      }
      await recordAudit({ actorEmail: user.email, actorName: user.name, targetEmail: user.email, action: "company.create", summary: `Firma angelegt: „${own.name}" (Einladungs-Code ${own.inviteCode})` });
      const res = NextResponse.json({ company: { id: own.id, name: own.name, inviteCode: own.inviteCode } }, { status: 201 });
      res.headers.set("Set-Cookie", sessionCookieHeader(createSessionToken({ id: next.id, email: next.email, name: next.name, role: "lead", epoch: next.sessionEpoch || 0, sid: user.sid })));
      return res;
    }
    const existed = await companyOfOwner(me.email);
    let company = await createCompany(me, name, user.demo ? {} : { gutschein: await gemerkterGutschein(me) });
    // Anlege-Ablauf (Typeform-Sheet): Branche + Teamgröße gleich mit ablegen.
    const industry = cleanText(body.industry, 40);
    const teamSize = cleanText(body.teamSize, 20);
    const region = cleanRegion(body.region);
    if (industry || teamSize || region) {
      company = await saveCompanyProfile(company, {
        ...(industry ? { industry } : {}),
        ...(teamSize ? { teamSize } : {}),
        ...(region ? { region } : {}),
      });
    }
    if (!existed && !user.demo) await rewardsStartOff(company.id);
    if (!existed) {
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: user.email,
        action: "company.create",
        summary: `Firma angelegt: „${company.name}" (Einladungs-Code ${company.inviteCode})`,
      });
    }
    return NextResponse.json({ company: { id: company.id, name: company.name, inviteCode: company.inviteCode } }, { status: 201 });
  }

  if (action === "update") {
    // Firmen-Profil pflegen (Einstellungen): Name, Branche, Teamgröße, Logo.
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Nur Admins ändern die Firma." }, { status: 403 });
    }
    const own = await adminCompanyOf(me);
    if (!own) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
    const patch: { name?: string; industry?: string; teamSize?: string; logoUrl?: string; locationRequired?: boolean; startRule?: "objekt" | "km"; startFree?: boolean } = {};
    if (typeof body.locationRequired === "boolean") patch.locationRequired = body.locationRequired;
    // Eine Wahl statt zwei Schalter: "objekt" | "km" | "frei" (lib/startgate).
    if (body.startRule === "objekt" || body.startRule === "km") Object.assign(patch, { startRule: body.startRule, locationRequired: true });
    else if (body.startRule === "frei") patch.locationRequired = false;
    if (typeof body.startFree === "boolean") patch.startFree = body.startFree;
    const name = cleanText(body.name, 80);
    if (name) patch.name = name;
    const industry = cleanText(body.industry, 40);
    if (industry) patch.industry = industry;
    const teamSize = cleanText(body.teamSize, 20);
    if (teamSize) patch.teamSize = teamSize;
    if (typeof body.logoUrl === "string" && (body.logoUrl.startsWith("data:image/") || body.logoUrl === "")) {
      if (body.logoUrl.length > 400_000) {
        return NextResponse.json({ error: "Logo zu groß." }, { status: 400 });
      }
      patch.logoUrl = body.logoUrl;
    }
    const company = await saveCompanyProfile(own, patch);
    return NextResponse.json({ company: { id: company.id, name: company.name, industry: company.industry, teamSize: company.teamSize, logoUrl: company.logoUrl, locationRequired: company.locationRequired !== false, startRule: startRuleOf(company) } });
  }

  // ── Recht & Lebenszyklus (Stefan, 23:24 Uhr) ─────────────────────
  // Jeder dieser Schritte wird im fälschungssicheren Protokoll
  // (Hash-Kette, lib/audit) festgehalten: wer, wann, was. Zeiten und
  // Protokolle der betroffenen Person werden NIE gelöscht — sie
  // bleiben unter ihrer E-Mail dokumentiert (Aufbewahrung).
  if (action === "leave") {
    // AUSTRITT: Mitglied verlässt die Firma selbst. Der Inhaber kann
    // nicht „austreten" — für ihn gilt der Kündigungs-Ablauf.
    const company = await companyOfUser(me);
    if (!company) return NextResponse.json({ error: "Du bist in keiner Firma." }, { status: 400 });
    if (company.ownerEmail === me.email.toLowerCase()) {
      return NextResponse.json({ error: "Als Inhaber kündigst du das Konto statt auszutreten." }, { status: 400 });
    }
    await rememberFormer(company.id, me, "ausgetreten");
    // Festhalten, zu welcher Firma die alten Zeiten gehören, sonst sähe sie die nächste (lib/employers).
    Object.assign(me, endWorkplace(me, company.id));
    if (me.memberRole === "admin") me.role = "solo";
    me.memberRole = undefined;
    me.sessionEpoch = (me.sessionEpoch || 0) + 1;
    await saveUser(me);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: company.ownerEmail,
      companyId: company.id,
      action: "company.leave",
      summary: `${user.name} ist aus der Firma „${company.name}" ausgetreten. Die Zeiten bleiben dokumentiert.`,
    });
    await notifyUser({
      userEmail: company.ownerEmail,
      companyId: company.id,
      kind: "invite",
      title: "Mitglied ausgetreten",
      body: `${user.name} hat „${company.name}" verlassen. Alle Zeiten der Person bleiben im Protokoll erhalten.`,
    });
    // Keine verwaisten Rechte: KI-Zugänge (MCP) dieser Person für diese Firma enden mit.
    await revokeTokensOf(me.email, company.id).catch(() => 0);
    const token = createSessionToken({ id: me.id, email: me.email, name: me.name, role: me.role, epoch: me.sessionEpoch, demo: user.demo, sid: user.sid });
    const res = NextResponse.json({ left: true, company: company.name });
    res.headers.set("Set-Cookie", sessionCookieHeader(token));
    return res;
  }

  // Vor dem Ende steht die Vorschau (Stefan, 30.12.2026, 05:17): was hängt an dem Objekt oder der Person?
  if (action === "site.impact" || action === "member.impact") {
    if (user.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    if (action === "site.impact") {
      const site = (company.sites || []).find((x) => x.id === String(body.siteId || ""));
      if (!site) return NextResponse.json({ error: "Einsatzort nicht gefunden." }, { status: 404 });
      return NextResponse.json({ impact: await siteImpact(company, site), others: (company.sites || []).filter((x) => x.id !== site.id).map((x) => x.name) });
    }
    const email = String(body.email || "").trim().toLowerCase();
    if (!(await findMember(email, company.id))) return NextResponse.json({ error: "Diese Person ist kein Mitglied deiner Firma." }, { status: 404 });
    return NextResponse.json({ impact: await memberImpact(company, email) });
  }

  if (action === "member.remove") {
    // ENTFERNEN durch den Admin: Zugang endet sofort (Sitzungs-Epoche
    // steigt → alte Sitzungen ungültig), Zeiten bleiben dokumentiert.
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "E-Mail wird gebraucht." }, { status: 400 });
    if (email === company.ownerEmail.toLowerCase()) {
      return NextResponse.json({ error: "Den Inhaber der Firma kann niemand entfernen." }, { status: 403 });
    }
    if (email === me.email.toLowerCase()) {
      return NextResponse.json({ error: "Dich selbst kannst du nicht entfernen." }, { status: 400 });
    }
    const target = await findMember(email, company.id);
    if (!target) {
      return NextResponse.json({ error: "Diese Person ist kein Mitglied deiner Firma." }, { status: 404 });
    }
    if (target.memberRole === "admin" && company.ownerEmail.toLowerCase() !== me.email.toLowerCase()) {
      return NextResponse.json({ error: "Admins entfernt nur der Inhaber." }, { status: 403 });
    }
    // Erst der Plan, dann der Zugang: geplante Einsätze fallen weg oder gehen an jemand anderen (body.plan).
    // Ohne Angabe bleibt es beim alten Verhalten, damit ältere App-Stände weiter gehen.
    const endPlan = planOf(body.plan);
    let planDone: { changed: number; left: number } | null = null;
    if (endPlan) {
      const done = await endMemberPlan(company, email, endPlan, { email: user.email, name: user.name });
      if (!done.ok) {
        return NextResponse.json(
          { error: done.reason === "running" ? `${target.name} hat gerade eine Schicht laufen. Erst wenn sie beendet ist, kannst du den Zugang beenden.` : "Wähle, wer die Einsätze übernimmt.", reason: done.reason },
          { status: 409 },
        );
      }
      planDone = { changed: done.changed, left: done.left };
    }
    await rememberFormer(company.id, target, "entfernt");
    Object.assign(target, endWorkplace(target, company.id));
    if (target.memberRole === "admin") target.role = "solo";
    target.memberRole = undefined;
    target.sessionEpoch = (target.sessionEpoch || 0) + 1;
    await saveUser(target);
    // Entfernt heißt entfernt (Konten-Prüfung, 22.12.2026): Der Firmen-Code und offene Links lassen die Person
    // nicht wieder herein, offene Einladungen an ihre Adresse gelten nicht mehr, KI-Zugänge enden.
    // Zurück kommt sie nur mit einer neuen Einladung an genau diese Adresse.
    await markRemoved(company, email, true);
    // Wer geht, steht an keinem Objekt mehr als Leitung (lib/site-leads).
    const ohne = dropLeadEverywhere(company.sites, email);
    if (ohne) await mergeCompany(company, { ...company, sites: ohne }).catch(() => company);
    await revokeOpenInvitesTo(company.id, email).catch(() => 0);
    await revokeTokensOf(email, company.id).catch(() => 0);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: email,
      action: "company.member-remove",
      summary: `${target.name} wurde aus „${company.name}" entfernt. Zugang beendet; die Zeiten der Person bleiben dokumentiert.`,
    });
    await notifyUser({
      userEmail: email,
      kind: "invite",
      title: "Zugang beendet",
      body: `Dein Zugang zu „${company.name}" wurde vom Admin beendet. Deine dokumentierten Zeiten bleiben bei der Firma gespeichert.`,
    });
    return NextResponse.json({ removed: email, ...(planDone ? { plan: planDone } : {}) });
  }

  if (action === "cancel" || action === "cancel.undo") {
    // KÜNDIGEN (Abo/Konto): nur der Inhaber. Frist sichtbar: wirksam
    // zum Monatsende. Daten/Zeiten bleiben erhalten (Aufbewahrung) —
    // gekündigt heißt nicht gelöscht.
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await companyOfOwner(me.email);
    if (!company) return NextResponse.json({ error: "Du bist noch in keiner Firma." }, { status: 404 });
    if (action === "cancel.undo") {
      // Gekündigt wird auch direkt am Tarif (PATCH /api/company/tarif, so machen es die Apps): dann steht das Ende nur am Abo.
      if (!company.cancelledAt && !company.billing?.endsAt) return NextResponse.json({ error: "Keine Kündigung offen." }, { status: 400 });
      // Erst das Abo, dann die Firma: scheitert die Zahlungsseite, bleibt die Kündigung sichtbar offen.
      if (billingOn()) {
        try {
          await cancelPlan(company, false);
        } catch (e) {
          console.error("[billing]", e instanceof Error ? e.message : e);
          return NextResponse.json({ error: "Das hat gerade nicht geklappt. Bitte gleich noch einmal." }, { status: 502 });
        }
      }
      if (company.cancelledAt) await mergeCompany(company, { ...company, cancelledAt: undefined, cancelEffectiveAt: undefined });
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: user.email,
        action: "company.cancel-undo",
        summary: `Kündigung für „${company.name}" zurückgenommen.`,
      });
      return NextResponse.json({ cancelled: false });
    }
    if (company.cancelledAt) {
      return NextResponse.json({ cancelled: true, effectiveAt: company.cancelEffectiveAt });
    }
    const now = new Date();
    const effective = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 0, 23, 59, 59)).toISOString();
    const updated: Company = { ...company, cancelledAt: now.toISOString(), cancelEffectiveAt: effective };
    // Ein Abo über den App Store kann nur die Person selbst bei Apple beenden: das sagt die Antwort (appstore: true).
    // Läuft ein Stripe-Abo, endet es mit: sonst würde weiter abgebucht. Ohne Abo stuft der Zeit-Job zurück (endExpired).
    if (billingOn()) await cancelPlan(company);
    await mergeCompany(company, updated);
    const churn = readChurn(body);
    await recordChurn({ companyId: company.id, companyName: company.name, byEmail: user.email.toLowerCase(), from: tarifIdOf(company), via: "cancel", ...churn });
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: user.email,
      action: "company.cancel",
      summary: `Abo für „${company.name}" gekündigt — wirksam zum ${new Date(effective).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}. Grund: ${churnLabel(churn.reason)}. Alle Daten und Zeiten bleiben erhalten.`,
    });
    return NextResponse.json({ cancelled: true, effectiveAt: effective, ...(company.appstore && !company.appstore.ended ? { appstore: true } : {}) });
  }

  if (action === "join") {
    if (!(await rateLimitOk(`join:${clientIp(req)}`, 20, 10 * 60 * 1000))) {
      return NextResponse.json({ error: "Zu viele Versuche. Bitte kurz warten." }, { status: 429 });
    }
    const code = String(body.code || "").replace(/[\s-]/g, "");
    const wanted = await companyByInviteCode(code);
    if (!wanted) {
      // Sechs Ziffern stehen in der Einladungs-Mail, sechs Zeichen im Firmen-Code. In der App tippten Eingeladene die Ziffern hier ein und
      // bekamen „falsch" (Stefan, 30.12.2026, 04:19, M15). Jetzt gilt der Code auch hier, mit der Rolle aus der Einladung.
      const personal = /^\d{6}$/.test(code) ? await joinByMailCode(me, code, body.source) : null;
      if (personal?.ok) {
        const fresh = await findUser(user.email);
        const res = NextResponse.json({ company: { id: personal.company.id, name: personal.company.name } });
        if (fresh && fresh.role !== user.role) res.headers.set("Set-Cookie", sessionCookieHeader(createSessionToken({ id: fresh.id, email: fresh.email, name: fresh.name, role: fresh.role, epoch: fresh.sessionEpoch || 0, demo: user.demo, sid: user.sid })));
        return res;
      }
      if (personal) return NextResponse.json({ error: personal.locked ? "Der Code wurde zu oft eingegeben und gilt nicht mehr. Bitte deine Leitung, die Einladung noch einmal zu senden." : "Der Code stimmt nicht. Bitte prüfe die Ziffern in deiner Einladungs-Mail." }, { status: 404 });
      return NextResponse.json({ error: "Dieser Code gehört zu keiner Firma." }, { status: 404 });
    }
    // Von der Leitung entfernt: der alte Code öffnet die Tür nicht wieder (Konten-Prüfung, 22.12.2026).
    if (wasRemoved(wanted, me.email) && wanted.ownerEmail !== me.email.toLowerCase()) {
      return NextResponse.json({ error: "Dein Zugang zu dieser Firma wurde beendet. Bitte deine Leitung um eine neue Einladung an deine E-Mail-Adresse." }, { status: 403 });
    }
    const company = await joinCompany(me, code, body.source);
    if (!company) return NextResponse.json({ error: "Beitritt hat nicht geklappt." }, { status: 400 });
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: company.ownerEmail,
      action: "company.join",
      summary: `${user.name} ist der Firma „${company.name}" beigetreten.`,
    });
    if (company.ownerEmail !== user.email.toLowerCase()) {
      await notifyUser({
        userEmail: company.ownerEmail,
        companyId: company.id,
        kind: "invite",
        title: "Neues Mitglied in deiner Firma",
        body: `${user.name} ist „${company.name}" per Einladungs-Code beigetreten.`,
      });
    }
    const res = NextResponse.json({ company: { id: company.id, name: company.name } });
    // Der Beitritt kann die Rolle geändert haben (Inhaber → Mitglied):
    // Session mit der frischen Rolle neu ausstellen, damit sie sofort gilt.
    const fresh = await findUser(user.email);
    if (fresh && fresh.role !== user.role) {
      // Die Geräte-Sitzung bleibt dieselbe, sonst ließe sich dieses Gerät nicht mehr einzeln abmelden.
      const token = createSessionToken({ id: fresh.id, email: fresh.email, name: fresh.name, role: fresh.role, epoch: fresh.sessionEpoch || 0, demo: user.demo, sid: user.sid });
      res.headers.set("Set-Cookie", sessionCookieHeader(token));
    }
    return res;
  }

  if (action === "invite") {
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const to = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(to) || to.length > 254) {
      return NextResponse.json({ error: "Bitte eine gültige E-Mail angeben." }, { status: 400 });
    }
    // Rolle der Einladung: "worker" (Standard), "client" (Auftraggeber,
    // auch über das alte Feld client:true) oder "admin" (Mitwirkende auf
    // Ebene des Inhabers). Admin vergibt NUR der Inhaber — nie ein
    // Mitarbeiter und auch kein weiterer Admin.
    const inviteRole: "worker" | "client" | "admin" =
      body.role === "admin" ? "admin" : body.client === true || body.role === "client" ? "client" : "worker";
    if (inviteRole === "admin") {
      if (company.ownerEmail.toLowerCase() !== me.email.toLowerCase()) {
        return NextResponse.json({ error: "Admin-Zugang vergibt nur der Inhaber der Firma." }, { status: 403 });
      }
      if (to === me.email.toLowerCase()) {
        return NextResponse.json({ error: "Das bist du selbst." }, { status: 400 });
      }
    }
    const asClient = inviteRole === "client";
    // Admins stuft niemand über den Umweg „als Auftraggeber einladen“ um (Konten-Prüfung, 22.12.2026): Vorher wurde
    // ein Admin so zum Kunden, behielt aber die Leitungs-Rolle am Konto, und das konnte auch ein anderer Admin auslösen.
    const already = await findMember(to, company.id);
    if (already?.memberRole === "admin" && inviteRole !== "admin") {
      return NextResponse.json({ error: "Diese Person ist Admin. Admin-Zugänge entfernst du ganz, eine Umstufung gibt es nicht." }, { status: 400 });
    }
    // Eine Adresse, eine gültige Einladung: ältere offene Links an dieselbe Adresse gelten ab jetzt nicht mehr.
    await revokeOpenInvitesTo(company.id, to);
    if (asClient) {
      // Client-Einladung merken: Beim Beitritt gilt die Client-Rolle.
      const clientEmails = [...new Set([...(company.clientEmails || []), to])];
      // Aus der Objekt-Akte: das Objekt gleich diesem Auftraggeber zuordnen.
      const siteId = typeof body.siteId === "string" ? body.siteId : "";
      // Die Apps schicken teils nur den Objektnamen (`site`): dann zählt der Name (M24).
      const siteName = (cleanText(body.site, 80) || "").toLowerCase();
      const target = (company.sites || []).find((s) => (siteId ? s.id === siteId : Boolean(siteName) && s.name.trim().toLowerCase() === siteName));
      const sites = target ? (company.sites || []).map((s) => (s === target ? { ...s, clientEmail: to } : s)) : company.sites;
      await mergeCompany(company, { ...company, clientEmails, ...(target ? { sites } : {}) });
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: to,
        action: "company.client-invite",
        summary: `${to} als Client (Auftraggeber) zu „${company.name}" eingeladen.`,
      });
    }
    // Einladungs-LINK erzeugen + per Mail schicken (Stefan, 23:52 Uhr):
    // Die App erkennt den Link auf /einladung/<token> automatisch.
    const linkInvite = await createInvite(company, inviteRole, { email: user.email, name: user.name }, to, cleanText(body.site, 80));
    const appUrl = appBaseUrl();
    // Der Code steht nur in der Mail an die eingeladene Adresse. Die Antwort an die Leitung nennt ihn nie.
    const sent = await sendInviteLinkMail({
      to,
      companyName: company.name,
      inviterName: user.name,
      url: `${appUrl}/einladung/${linkInvite.token}`,
      role: inviteRole,
      code: await issueInviteCode(linkInvite),
    }).catch(() => false);
    await markInviteSent(linkInvite.token, sent);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: to,
      action: "company.invite-mail",
      summary: `${to} als ${inviteRole === "admin" ? "Admin" : asClient ? "Auftraggeber" : "Mitarbeiter"} zu „${company.name}" eingeladen — Mail ${sent ? "verschickt" : "nicht verschickt (Link zum Weitergeben)"}.`,
    });
    // Hat die eingeladene Person schon ein Konto, erfährt sie es auch in der App.
    const invited = await findUser(to);
    if (invited && invited.email.toLowerCase() !== user.email.toLowerCase()) {
      // Ist sie schon Mitglied und wird jetzt Client, gilt die Rolle sofort.
      const here = asClient ? already : null;
      if (here && here.memberRole !== "client" && here.memberRole !== "admin") await saveUser({ ...here, memberRole: "client" });
      await notifyUser({
        userEmail: invited.email,
        companyId: company.id,
        kind: "invite",
        title: `Einladung zu „${company.name}"`,
        body: inviteRole === "admin"
          ? `${user.name} lädt dich als Admin ein — du verwaltest Objekte, Team und Zeiten mit. Öffne den Einladungs-Link in deiner E-Mail.`
          : asClient
          ? `${user.name} lädt dich als Auftraggeber ein — du siehst deine Objekte und kannst Kontrollen eintragen. Öffne einfach den Einladungs-Link in deiner E-Mail.`
          : `${user.name} lädt dich ein — tippe auf „Beitreten" auf deiner Startseite oder öffne den Link in deiner E-Mail.`,
      });
    }
    return NextResponse.json({ mailSent: sent, inviteCode: company.inviteCode, client: asClient, role: inviteRole, demo: Boolean(user.demo), token: linkInvite.token, invitePath: `/einladung/${linkInvite.token}` });
  }

  if (action === "invite.link") {
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const role = body.role === "client" ? "client" : body.role === "worker" ? "worker" : null;
    if (!role) return NextResponse.json({ error: "Rolle (worker/client) wird gebraucht." }, { status: 400 });
    const invite = await createInvite(company, role, { email: user.email, name: user.name }, undefined, cleanText(body.site, 80) || undefined);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: user.email,
      action: "company.invite-link",
      summary: `Einladungslink für ${role === "client" ? "Auftraggeber (Client)" : "Mitarbeiter"} zu „${company.name}" erstellt (gültig bis ${new Date(invite.expiresAt).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}).`,
    });
    return NextResponse.json(
      { token: invite.token, role: invite.role, expiresAt: invite.expiresAt, path: `/einladung/${invite.token}` },
      { status: 201 },
    );
  }

  if (action === "invite.resend") {
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const invite = await inviteByToken(String(body.token || ""));
    if (!invite || invite.companyId !== company.id || !invite.invitedEmail) {
      return NextResponse.json({ error: "Einladung nicht gefunden." }, { status: 404 });
    }
    if (invite.revokedAt) {
      return NextResponse.json({ error: "Diese Einladung ist zurückgezogen. Lade die Person neu ein." }, { status: 410 });
    }
    // Admin-Zugang vergibt nur die Inhaberin: also verlängert auch nur sie eine (abgelaufene) Admin-Einladung.
    if (invite.role === "admin" && company.ownerEmail.toLowerCase() !== me.email.toLowerCase()) {
      return NextResponse.json({ error: "Admin-Zugang vergibt nur der Inhaber der Firma." }, { status: 403 });
    }
    if (invite.usedBy.some((u) => u.email === invite.invitedEmail)) {
      return NextResponse.json({ error: "Die Einladung ist schon angenommen." }, { status: 409 });
    }
    if (!(await rateLimitOk(`invite-resend:${invite.token}`, 5, 60 * 60 * 1000))) {
      return NextResponse.json({ error: "Diese Einladung wurde gerade mehrfach gesendet. Bitte später noch einmal." }, { status: 429 });
    }
    const renewed = await renewInvite(invite);
    const appUrl = appBaseUrl();
    // Erneut senden bringt einen neuen Code mit, der alte gilt damit nicht mehr.
    const sent = await sendInviteLinkMail({
      to: invite.invitedEmail,
      companyName: company.name,
      inviterName: user.name,
      url: `${appUrl}/einladung/${invite.token}`,
      role: invite.role,
      code: await issueInviteCode(renewed),
    }).catch(() => false);
    await markInviteSent(invite.token, sent);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: invite.invitedEmail,
      action: "company.invite-resend",
      summary: `Einladung an ${invite.invitedEmail} erneut ${sent ? "verschickt" : "bereitgestellt (Mail nicht verschickt)"} — gültig bis ${new Date(renewed.expiresAt).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin" })}.`,
    });
    return NextResponse.json({ token: invite.token, mailSent: sent, expiresAt: renewed.expiresAt, invitePath: `/einladung/${invite.token}` });
  }

  if (action === "invite.revoke") {
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const invite = await inviteByToken(String(body.token || ""));
    if (!invite || invite.companyId !== company.id) {
      return NextResponse.json({ error: "Einladungslink nicht gefunden." }, { status: 404 });
    }
    if (!invite.revokedAt) {
      await revokeInvite(invite);
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: user.email,
        action: "company.invite-revoke",
        summary: `Einladungslink (${invite.role === "client" ? "Client" : "Mitarbeiter"}) zu „${company.name}" widerrufen.`,
      });
    }
    return NextResponse.json({ token: invite.token, revoked: true });
  }

  if (action === "member.role") {
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const email = String(body.email || "").trim().toLowerCase();
    const memberRole = body.memberRole === "client" ? "client" : body.memberRole === "worker" ? "worker" : null;
    if (email === company.ownerEmail.toLowerCase()) {
      return NextResponse.json({ error: "Die Rolle des Inhabers lässt sich nicht ändern." }, { status: 403 });
    }
    if (!EMAIL_RE.test(email) || !memberRole) {
      return NextResponse.json({ error: "E-Mail und Rolle (client/worker) werden gebraucht." }, { status: 400 });
    }
    const target = await findMember(email, company.id);
    if (!target) {
      return NextResponse.json({ error: "Diese Person ist kein Mitglied deiner Firma." }, { status: 404 });
    }
    if (target.memberRole === "admin") {
      return NextResponse.json({ error: "Admin-Zugänge entfernst du ganz, eine Umstufung gibt es nicht." }, { status: 400 });
    }
    target.memberRole = memberRole;
    await saveUser(target);
    // Client-Liste synchron halten, damit ein späterer Beitritt gleich zieht.
    const clientEmails =
      memberRole === "client"
        ? [...new Set([...(company.clientEmails || []), email])]
        : (company.clientEmails || []).filter((e) => e !== email);
    await mergeCompany(company, { ...company, clientEmails });
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: email,
      action: "company.member-role",
      summary: `${target.name} ist jetzt ${memberRole === "client" ? "Client (Auftraggeber)" : "Mitarbeiter"} in „${company.name}".`,
    });
    return NextResponse.json({ email, memberRole });
  }

  if (action === "site.client") {
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const siteId = String(body.siteId || "");
    const rawClient = typeof body.clientEmail === "string" ? body.clientEmail.trim().toLowerCase() : "";
    const sites = [...(company.sites || [])];
    const site = sites.find((s) => s.id === siteId);
    if (!site) return NextResponse.json({ error: "Einsatzort nicht gefunden." }, { status: 404 });
    if (rawClient) {
      const member = await findMember(rawClient, company.id);
      if (!member || member.memberRole !== "client") {
        return NextResponse.json({ error: "Diese E-Mail gehört zu keinem Client deiner Firma." }, { status: 400 });
      }
      site.clientEmail = rawClient;
    } else {
      delete site.clientEmail;
    }
    await mergeCompany(company, { ...company, sites });
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: rawClient || user.email,
      action: "site.client",
      summary: rawClient
        ? `Objekt „${site.name}" dem Client ${rawClient} zugeordnet.`
        : `Client-Zuordnung für „${site.name}" entfernt.`,
    });
    return NextResponse.json({ sites });
  }

  if (action === "site.leads") {
    // LEITUNG AM OBJEKT (Stefan, 02.01.2027): wer an diesem Objekt Ansprechperson ist. Nur eine Zuordnung, die Rechte
    // kommen weiter allein aus der Rolle. Eintragen lässt sich nur, wer die Firma ohnehin mitführt (lib/site-leads).
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const email = String(body.email || "").trim().toLowerCase();
    if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "E-Mail wird gebraucht." }, { status: 400 });
    const on = body.on !== false;
    const owner = email === company.ownerEmail.toLowerCase();
    const member = owner ? null : await findMember(email, company.id);
    const person = owner ? { email, memberRole: "admin" } : member ? { email: member.email, memberRole: member.memberRole } : null;
    const r = setSiteLead(company, { siteId: body.siteId, site: body.site }, email, on, person);
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status });
    if (r.changed) {
      await mergeCompany(company, { ...company, sites: r.sites });
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: email,
        action: "site.leads",
        summary: on ? `${email} ist jetzt Leitung am Objekt „${r.site.name}".` : `${email} ist nicht mehr Leitung am Objekt „${r.site.name}".`,
      });
      // Die Person erfährt es, außer sie hat sich selbst eingetragen.
      if (on && email !== me.email.toLowerCase()) {
        await notifyUser({ userEmail: email, companyId: company.id, kind: "invite", title: `Du leitest jetzt „${r.site.name}"`, body: `${user.name} hat dich als Leitung an diesem Objekt eingetragen.` }).catch(() => undefined);
      }
    }
    return NextResponse.json({ siteId: r.site.id, site: r.site.name, leads: r.leads });
  }

  if (action === "site.update") {
    // OBJEKT-DATEN PFLEGEN (Stefan, 12.12.2026, 14:15 Uhr, „ganz
    // wichtig"): Der Admin trägt zum Projekt/Objekt die VOLLSTÄNDIGE
    // Adresse ein — Straße, PLZ, Ort und Koordinaten — damit jeder
    // Einsatzort exakt hinterlegt ist und Mitarbeiter ihn im
    // Dashboard samt Navigation sehen. address wird serverseitig aus
    // den Teilen zusammengesetzt (eine Anzeige-Form überall).
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const siteId = String(body.siteId || "");
    const sites: JobSite[] = [...(company.sites || [])];
    const site = sites.find((s) => s.id === siteId);
    if (!site) return NextResponse.json({ error: "Einsatzort nicht gefunden." }, { status: 404 });
    const name = cleanText(body.name, 80);
    const lat = cleanCoord(body.lat, -90, 90);
    const lng = cleanCoord(body.lng, -180, 180);
    if (!name || lat === undefined || lng === undefined) {
      return NextResponse.json({ error: "Name und Standort (Breiten-/Längengrad) werden gebraucht." }, { status: 400 });
    }
    if (sites.some((s) => s.id !== siteId && s.name.trim().toLowerCase() === name.toLowerCase())) {
      return NextResponse.json({ error: "Diesen Einsatzort gibt es schon." }, { status: 400 });
    }
    const street = cleanText(body.street, 120);
    const zip = cleanText(body.zip, 12);
    const city = cleanText(body.city, 80);
    const composed = composeAddress({ street, zip, city }) || cleanText(body.address, 160);
    const oldName = site.name;
    site.name = name;
    // „Ich stehe am Objekt" setzt den Punkt genau. Ein neuer Punkt aus der Suche hebt das wieder auf (lib/startgate).
    if (body.pinned === true) site.pinned = true;
    else if (Math.abs(site.lat - lat) > 1e-6 || Math.abs(site.lng - lng) > 1e-6) delete site.pinned;
    site.lat = lat;
    site.lng = lng;
    site.radiusM = cleanRadius(body.radiusM);
    if (street) site.street = street; else delete site.street;
    if (zip) site.zip = zip; else delete site.zip;
    if (city) site.city = city; else delete site.city;
    if (composed) site.address = composed; else delete site.address;
    await mergeCompany(company, { ...company, sites });
    await renameSite(company.id, oldName, name);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: user.email,
      action: "site.update",
      summary: `Objekt „${site.name}" gepflegt: ${site.address || "ohne Adresse"} · Radius ${site.radiusM} m`,
    });
    return NextResponse.json({ sites });
  }

  if (action === "site.radius") {
    // Nur der Umkreis, in dem ein Schichtstart als „am Objekt" gilt (App: „Standort bei Schichten").
    if (user.role !== "lead") return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const sites: JobSite[] = [...(company.sites || [])];
    const wanted = String(body.site || "").trim().toLowerCase();
    const site = sites.find((x) => x.name.trim().toLowerCase() === wanted);
    if (!site) return NextResponse.json({ error: "Objekt nicht gefunden." }, { status: 404 });
    site.radiusM = cleanRadius(body.radiusM);
    await mergeCompany(company, { ...company, sites });
    await recordAudit({ actorEmail: user.email, actorName: user.name, targetEmail: user.email, action: "site.update", summary: `Umkreis für „${site.name}": ${site.radiusM} m` });
    return NextResponse.json({ sites });
  }

  if (action === "site.add" || action === "site.remove") {
    if (user.role !== "lead") {
      return NextResponse.json({ error: "Das darf nur die Leitung." }, { status: 403 });
    }
    const company = await adminCompanyOf(me);
    if (!company) return NextResponse.json({ error: "Lege zuerst deine Firma an." }, { status: 400 });
    const sites: JobSite[] = [...(company.sites || [])];
    if (action === "site.add") {
      const name = cleanText(body.name, 80);
      const lat = cleanCoord(body.lat, -90, 90);
      const lng = cleanCoord(body.lng, -180, 180);
      if (!name || lat === undefined || lng === undefined) {
        return NextResponse.json({ error: "Name und Standort (Breiten-/Längengrad) werden gebraucht." }, { status: 400 });
      }
      if (sites.some((s) => s.name.trim().toLowerCase() === name.toLowerCase())) {
        return NextResponse.json({ error: "Diesen Einsatzort gibt es schon." }, { status: 400 });
      }
      const street = cleanText(body.street, 120);
      const zip = cleanText(body.zip, 12);
      const city = cleanText(body.city, 80);
      const address = composeAddress({ street, zip, city }) || cleanText(body.address, 160);
      const clientMail = cleanText(body.clientEmail, 120);
      const site: JobSite = {
        id: randomUUID(),
        name,
        addedAt: new Date().toISOString(),
        ...(address ? { address } : {}),
        ...(street ? { street } : {}),
        ...(zip ? { zip } : {}),
        ...(city ? { city } : {}),
        ...(clientMail ? { clientEmail: clientMail.toLowerCase() } : {}),
        lat,
        lng,
        // Am Objekt gesetzter Punkt gilt als genau, auch ohne Straße (lib/startgate).
        ...(body.pinned === true ? { pinned: true } : {}),
        radiusM: cleanRadius(body.radiusM),
      };
      sites.push(site);
      const updated: Company = { ...company, sites };
      await mergeCompany(company, updated);
      if (!(await getSite(company.id, name))?.color) await upsertSite(company.id, { name, color: NEW_SITE_COLOR });
      await recordAudit({
        actorEmail: user.email,
        actorName: user.name,
        targetEmail: user.email,
        action: "site.add",
        summary: `Einsatzort angelegt: „${site.name}" · Radius ${site.radiusM} m`,
      });
      return NextResponse.json({ sites }, { status: 201 });
    }
    const siteId = String(body.siteId || "");
    const removed = sites.find((s) => s.id === siteId);
    const next = sites.filter((s) => s.id !== siteId);
    if (!removed) {
      return NextResponse.json({ error: "Einsatzort nicht gefunden." }, { status: 404 });
    }
    const sitePlan = planOf(body.plan);
    let siteDone = 0;
    if (sitePlan) {
      const done = await endSite(company, removed, sitePlan, { email: user.email, name: user.name });
      if (!done.ok) {
        return NextResponse.json(
          {
            error: done.reason === "running" ? `In „${removed.name}" läuft gerade eine Schicht (${(done.running || []).map((r) => r.name).join(", ")}). Erst wenn sie beendet ist, kannst du das Objekt beenden.` : "Wähle das Objekt, an das die Einsätze gehen.",
            reason: done.reason,
          },
          { status: 409 },
        );
      }
      siteDone = done.changed;
      // Auch die Auftraggeber erfahren es.
      for (const c of new Set([removed.clientEmail].filter(Boolean).map((x) => String(x).toLowerCase()))) {
        await notifyUser({ userEmail: c, kind: "invite", title: `„${removed.name}" ist beendet`, body: `${company.name} hat das Objekt beendet. Berichte und Kontrollen bis heute bleiben für dich sichtbar.` }).catch(() => undefined);
      }
    }
    // PROJEKT LÖSCHEN = ARCHIVIEREN (Recht/Lebenszyklus, 23:24 Uhr):
    // Nur der Admin (Rollen-Prüfung oben). Der Einsatzort verschwindet
    // aus den aktiven Listen, wird aber NICHT vernichtet: eine
    // Archiv-Kopie bleibt erhalten, und alle Zeiten/Protokolle mit
    // diesem Ortsnamen bleiben unverändert bestehen (Aufbewahrung).
    await putJson(`tmax/archive/sites/${company.id}/${removed.id}.json`, {
      ...removed,
      companyId: company.id,
      archivedAt: new Date().toISOString(),
      archivedBy: user.email,
    });
    const updated: Company = { ...company, sites: next };
    await mergeCompany(company, updated);
    await recordAudit({
      actorEmail: user.email,
      actorName: user.name,
      targetEmail: user.email,
      action: "site.remove",
      summary: `Projekt archiviert (nicht gelöscht): „${removed.name}" — Zeiten und Protokolle bleiben erhalten.`,
    });
    return NextResponse.json({ sites: next, ...(sitePlan ? { changed: siteDone } : {}) });
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}

/** Was mit dem Plan geschieht, wenn etwas endet: absagen oder verlegen. Ohne Angabe nichts (altes Verhalten). */
function planOf(raw: unknown): EndPlan | null {
  if (!raw || typeof raw !== "object") return null;
  const p = raw as { mode?: unknown; to?: unknown };
  if (p.mode === "cancel") return { mode: "cancel" };
  if (p.mode === "move" && typeof p.to === "string" && p.to.trim()) return { mode: "move", to: p.to.trim().slice(0, 120) };
  return null;
}
