import { getPass, passPaths } from "@/lib/market-pass";
import { ownStaff } from "@/lib/staff";
import { NextResponse } from "next/server";
import { dropArchiv } from "@/lib/archiv";
import { removeIosDevice } from "@/lib/apns";
import { forgetApple } from "@/lib/apple-app";
import { recordAudit } from "@/lib/audit";
import { clearCookieHeader, findUser } from "@/lib/auth";
import { companyOfOwner } from "@/lib/company";
import { revokeTokensOf } from "@/lib/connectors";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, listJson, listPaths, putJson } from "@/lib/store";
import { saveUser, patchUser } from "@/lib/auth";
import { listIosDevices, listSubscriptions } from "@/lib/push";
import type { Person } from "@/lib/market";
import { esc, sendMail } from "@/lib/mail";
import type {
  Absence,
  ChatMessage,
  FormSubmission,
  MaterialOrder,
  Shift,
  StoredUser,
  Task,
} from "@/lib/types";

/**
 * Datenschutz (Bündel 10, Einstellungen): Der Nutzer sieht, was über
 * ihn gespeichert ist (Zähler), lädt seine Daten als JSON herunter
 * und kann sein Konto löschen. Firmen-Inhaber stellen die Löschung
 * von Konto und Firma in der App (13.12.2026, App-Store- und
 * Play-Vorgabe: jede Person muss die Löschung selbst anstoßen können):
 * der Antrag wird gespeichert und binnen 30 Tagen von Hand erledigt,
 * weil Arbeitszeiten der Mitarbeiter Aufbewahrungsfristen haben. Bis
 * dahin lässt er sich zurücknehmen.
 */

type DeletionRequest = { email: string; name: string; companyId: string; companyName: string; requestedAt: string; dueBy: string };
const DELETION_DAYS = 30;
const deletionPath = (email: string) => `tmax/deletion-requests/${enc(email)}.json`;

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const marketPath = (email: string) => `tmax/market/people/${enc(email)}.json`;
const userPath = (email: string) => `tmax/users/${enc(email)}.json`;

async function ownData(email: string) {
  const lower = email.toLowerCase();
  const [user, shifts, tasks, notifications] = await Promise.all([
    findUser(email),
    listJson<Shift>(`tmax/shifts/${enc(email)}/`),
    listJson<Task>("tmax/tasks/").catch(() => [] as Task[]),
    listJson(`tmax/notifications/${enc(email)}/`),
  ]);
  return { user, shifts, tasks: tasks.filter((t) => t.forEmail.toLowerCase() === lower), notifications };
}

/** Zähler für die Seite „Gespeicherte Daten“ in den Apps (7.11). Nur mit `?all=1`: „Mehr“ fragt oft und braucht sie nicht. */
async function moreCounts(user: StoredUser) {
  const lower = user.email.toLowerCase(), cid = user.companyId;
  const mine = async <T,>(prefix: string, who: (x: T) => string | undefined) => (cid ? (await listJson<T>(`${prefix}${cid}/`).catch(() => [] as T[])).filter((x) => who(x)?.toLowerCase() === lower).length : 0);
  const [schedule, absences, orders, forms, chat, staff] = await Promise.all([
    listPaths(`tmax/schedule/${enc(lower)}/`).then((l) => l.length).catch(() => 0),
    mine<Absence>("tmax/absences/", (a) => a.userEmail),
    mine<MaterialOrder>("tmax/materials/", (o) => o.userEmail),
    mine<FormSubmission>("tmax/forms/submissions/", (f) => f.byEmail),
    mine<ChatMessage>("tmax/chat/", (m) => m.fromEmail),
    ownStaff(user).catch(() => null),
  ]);
  return { schedule, absences, orders, forms, chat, staff: Boolean(staff) };
}

/** Übersicht: Was ist über mich gespeichert? (nur Zähler + Konto). */
export async function GET(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const ask = new URL(req.url).searchParams;
  // „Mehr“ in den Apps braucht nur Löschantrag und Einwilligung. Die Zähler lesen alle Schichten und Aufgaben und kosten jedes Mal.
  if (ask.get("kurz") === "1") {
    const [me, firm] = await Promise.all([findUser(session.email), companyOfOwner(session.email)]);
    if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
    const open = firm ? await getJson<DeletionRequest>(deletionPath(session.email)).catch(() => null) : null;
    return NextResponse.json({ deletionDueBy: open?.dueBy, aiConsentAt: me.aiConsentAt || null, isCompanyOwner: Boolean(firm) });
  }
  const [{ user, shifts, tasks, notifications }, ios, web, market] = await Promise.all([ownData(session.email), listIosDevices(session.email), listSubscriptions(session.email), getJson<Person>(marketPath(session.email))]);
  if (!user) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const company = await companyOfOwner(session.email);
  const deletion = company ? await getJson<DeletionRequest>(deletionPath(session.email)).catch(() => null) : null;
  const more = ask.get("all") === "1" ? await moreCounts(user) : undefined;
  return NextResponse.json({
    deletionDueBy: deletion?.dueBy,
    account: { name: user.name, email: user.email, createdAt: user.createdAt },
    counts: {
      shifts: shifts.length,
      tasks: tasks.length,
      notifications: notifications.length,
      pushDevices: ios.length + web.length,
    },
    more,
    marketProfile: Boolean(market),
    aiConsentAt: user.aiConsentAt || null,
    isCompanyOwner: Boolean(company),
    storage:
      "Dein Standort wird beim Start und Ende einer Schicht erfasst, oder wenn du ihn selbst teilst. Fotos liegen dort, wo du sie hinzufügst: Rundgänge, Chat, Belege und Objekte.",
  });
}

/** Aktionen: export (JSON-Download) · deleteAccount (mit E-Mail-Bestätigung). */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Bitte melde dich neu an." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Dein Konto wurde nicht gefunden. Bitte melde dich neu an." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const lower = me.email.toLowerCase();

  if (action === "export") {
    const { user, shifts, tasks, notifications } = await ownData(me.email);
    const companyId = user?.companyId;
    const [schedule, market, devices] = await Promise.all([
      listJson(`tmax/schedule/${enc(me.email)}/`),
      getJson<Person>(marketPath(me.email)),
      listIosDevices(me.email),
    ]);
    const [absences, orders, submissions, chats] = await Promise.all([
      companyId
        ? listJson<Absence>(`tmax/absences/${companyId}/`).catch(() => [] as Absence[])
        : Promise.resolve([] as Absence[]),
      companyId
        ? listJson<MaterialOrder>(`tmax/materials/${companyId}/`).catch(() => [] as MaterialOrder[])
        : Promise.resolve([] as MaterialOrder[]),
      companyId
        ? listJson<FormSubmission>(`tmax/forms/submissions/${companyId}/`).catch(() => [] as FormSubmission[])
        : Promise.resolve([] as FormSubmission[]),
      companyId
        ? listJson<ChatMessage>(`tmax/chat/${companyId}/`).catch(() => [] as ChatMessage[])
        : Promise.resolve([] as ChatMessage[]),
    ]);
    const { passwordHash: _pw, tempPasswordHash: _tpw, appleKey: _apple, ...account } = (user || {}) as StoredUser;
    const payload = {
      exportedAt: new Date().toISOString(),
      account,
      shifts,
      tasks,
      absences: absences.filter((a) => a.userEmail.toLowerCase() === lower),
      materialOrders: orders.filter((o) => o.userEmail.toLowerCase() === lower),
      formSubmissions: submissions.filter((s) => s.byEmail.toLowerCase() === lower),
      chatMessages: chats.filter((m) => m.fromEmail.toLowerCase() === lower),
      notifications,
      schedule,
      marketProfile: market,
      marketPass: await getPass(me.email),
      staffData: await ownStaff(me),
      pushDevices: devices.map((d) => ({ type: "iPhone", createdAt: d.createdAt })),
    };
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="stundello-meine-daten.json"`,
      },
    });
  }

  // Einwilligung für Nello erteilen oder widerrufen, gilt sofort.
  if (action === "aiConsent") {
    const aiConsentAt = body.yes === true ? new Date().toISOString() : undefined;
    // Nur dieses Feld: ein gleichzeitiges Speichern des Kontos darf die Erlaubnis nicht wieder löschen.
    await patchUser(me.email, ({ aiConsentAt: _was, ...rest }) => (aiConsentAt ? { ...rest, aiConsentAt } : rest));
    await recordAudit({ actorEmail: me.email, actorName: me.name, targetEmail: me.email, action: "account.ai-consent", summary: aiConsentAt ? "Nello darf Fragen an das Sprachmodell schicken." : "Einwilligung für Nello widerrufen." });
    return NextResponse.json({ ok: true, aiConsentAt: aiConsentAt || null });
  }

  if (action === "cancelDeletion") {
    await deleteJson(deletionPath(me.email)).catch(() => undefined);
    return NextResponse.json({ ok: true });
  }

  // Die Demo gehört allen: ihr Konto löscht niemand.
  if (action === "deleteAccount" && session.demo) {
    return NextResponse.json({ error: "Das ist die Demo. Dein echtes Konto löschst du hier, wenn du damit angemeldet bist." }, { status: 403 });
  }
  if (action === "deleteAccount") {
    if (String(body.confirm || "").trim().toLowerCase() !== lower) {
      return NextResponse.json(
        { error: "Bitte zur Bestätigung deine E-Mail-Adresse eingeben." },
        { status: 400 },
      );
    }
    const company = await companyOfOwner(me.email);
    if (company) {
      const now = new Date();
      const request: DeletionRequest = {
        email: me.email,
        name: me.name,
        companyId: company.id,
        companyName: company.name,
        requestedAt: now.toISOString(),
        dueBy: new Date(now.getTime() + DELETION_DAYS * 86400000).toISOString(),
      };
      await putJson(deletionPath(me.email), request);
      await recordAudit({
        actorEmail: me.email,
        actorName: me.name,
        targetEmail: me.email,
        action: "account.delete",
        summary: `Löschung von Konto und Firma „${company.name}" beantragt, Frist ${DELETION_DAYS} Tage.`,
      });
      await sendMail({
        to: me.email,
        subject: "Deine Löschung ist beantragt",
        html: `<p>Hallo ${esc(me.name || "")},</p><p>du hast die Löschung deines Kontos und deiner Firma „${esc(company.name)}" beantragt. Wir erledigen das innerhalb von ${DELETION_DAYS} Tagen. Bis dahin kannst du den Antrag in den Einstellungen unter Datenschutz zurücknehmen.</p>`,
      }).catch(() => false);
      return NextResponse.json({ ok: true, pending: true, dueBy: request.dueBy });
    }
    // Eigene Datensätze entfernen: Schichten, Benachrichtigungen,
    // Verträge, Konto. Firmen-Daten anderer (Aufgaben an Kollegen,
    // Chat-Verläufe) bleiben als Betriebs-Unterlagen bestehen.
    const [shifts, notifications, contracts] = await Promise.all([
      listJson<Shift>(`tmax/shifts/${enc(me.email)}/`),
      listJson<{ id: string }>(`tmax/notifications/${enc(me.email)}/`),
      listJson<{ id: string }>(`tmax/contracts/${enc(me.email)}/`),
    ]);
    // Arbeitszeiten für eine Firma sind Betriebs-Unterlagen mit Aufbewahrungs-
    // pflicht (MiLoG § 17: 2 Jahre, steuerlich länger) — sie bleiben bei der
    // Firma. Nur ohne Firma (eigene Zeiterfassung) werden sie gelöscht
    // (Sicherheits-Prüfung, 13.12.2026).
    const keepShifts = Boolean(me.companyId);
    if (!keepShifts) for (const s of shifts) await deleteJson(`tmax/shifts/${enc(me.email)}/${s.id}.json`);
    for (const n of notifications) await deleteJson(`tmax/notifications/${enc(me.email)}/${n.id}.json`);
    for (const c of contracts) await deleteJson(`tmax/contracts/${enc(me.email)}/${c.id}.json`);
    await dropArchiv(me.email).catch(() => undefined);
    // Alles, was nur an dieser Person hängt: Push-Geräte, Marktplatz-Profil,
    // eigener KI-Schlüssel, Verfügbarkeit und Sitzungen.
    for (const d of await listIosDevices(me.email)) await removeIosDevice(me.email, d.token);
    for (const prefix of [`tmax/push/${enc(me.email)}/`, `tmax/sessions/${enc(me.email)}/`]) for (const path of await listPaths(prefix)) await deleteJson(path).catch(() => undefined);
    for (const path of [marketPath(me.email), ...passPaths(me.email), `tmax/byok/${enc(me.email)}.json`, `tmax/availability/${enc(me.email)}.json`]) await deleteJson(path).catch(() => undefined);
    // Keine verwaisten Rechte: KI-Zugänge (MCP) enden mit dem Konto.
    await revokeTokensOf(me.email).catch(() => 0);
    // Apple verlangt, dass „Mit Apple anmelden“ mit dem Konto endet.
    await forgetApple(me);
    await deleteJson(userPath(me.email));
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "account.delete",
      summary: `Konto selbst gelöscht (${keepShifts ? `${shifts.length} Schichten bleiben bei der Firma` : `${shifts.length} Schichten entfernt`}, ${notifications.length} Hinweise entfernt).`,
    });
    return NextResponse.json(
      { ok: true },
      { headers: { "Set-Cookie": clearCookieHeader() } },
    );
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
