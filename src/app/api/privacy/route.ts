import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { clearCookieHeader, findUser } from "@/lib/auth";
import { companyOfOwner } from "@/lib/company";
import { currentUser } from "@/lib/session";
import { deleteJson, getJson, listJson, putJson } from "@/lib/store";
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

/** Übersicht: Was ist über mich gespeichert? (nur Zähler + Konto). */
export async function GET() {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const { user, shifts, tasks, notifications } = await ownData(session.email);
  if (!user) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const company = await companyOfOwner(session.email);
  const deletion = company ? await getJson<DeletionRequest>(deletionPath(session.email)).catch(() => null) : null;
  return NextResponse.json({
    deletionDueBy: deletion?.dueBy,
    account: { name: user.name, email: user.email, createdAt: user.createdAt },
    counts: {
      shifts: shifts.length,
      tasks: tasks.length,
      notifications: notifications.length,
    },
    isCompanyOwner: Boolean(company),
    storage:
      "Standort wird nur im Moment des Schichtstarts erfasst. Fotos liegen nur in Rundgängen und der Session-Story.",
  });
}

/** Aktionen: export (JSON-Download) · deleteAccount (mit E-Mail-Bestätigung). */
export async function POST(req: Request) {
  const session = await currentUser();
  if (!session) return NextResponse.json({ error: "Nicht eingeloggt." }, { status: 401 });
  const me = await findUser(session.email);
  if (!me) return NextResponse.json({ error: "Nutzer nicht gefunden." }, { status: 404 });
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");
  const lower = me.email.toLowerCase();

  if (action === "export") {
    const { user, shifts, tasks, notifications } = await ownData(me.email);
    const companyId = user?.companyId;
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
    const { passwordHash: _pw, tempPasswordHash: _tpw, ...account } = (user || {}) as StoredUser;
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
    };
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="schifta-meine-daten.json"`,
      },
    });
  }

  if (action === "cancelDeletion") {
    await deleteJson(deletionPath(me.email)).catch(() => undefined);
    return NextResponse.json({ ok: true });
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

  return NextResponse.json({ error: "Unbekannte Aktion." }, { status: 400 });
}
