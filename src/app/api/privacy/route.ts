import { getPass } from "@/lib/market-pass";
import { ownStaff } from "@/lib/staff";
import { NextResponse } from "next/server";
import { recordAudit } from "@/lib/audit";
import { clearCookieHeader, findUser, patchUser } from "@/lib/auth";
import { companyOfOwner } from "@/lib/company";
import { cancelDeletion, deleteAccount as deleteAccountData, DELETION_DAYS, deletionPath, requestDeletion, type DeletionRequest } from "@/lib/konto-loeschen";
import { listMemos } from "@/lib/nello-memory";
import { currentUser } from "@/lib/session";
import { getJson, listJson, listPaths } from "@/lib/store";
import { listIosDevices, listSubscriptions } from "@/lib/push";
import type { Person } from "@/lib/market";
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
 * der Antrag wird gespeichert, der Betreiber bekommt Bescheid und
 * Erinnerungen, erledigt wird er binnen 30 Tagen von Hand,
 * weil Arbeitszeiten der Mitarbeiter Aufbewahrungsfristen haben. Bis
 * dahin lässt er sich zurücknehmen.
 */

const enc = (email: string) => encodeURIComponent(email.toLowerCase());
const marketPath = (email: string) => `tmax/market/people/${enc(email)}.json`;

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
      "Dein Standort wird nur in einzelnen Momenten erfasst: bei Start, Pause und Ende einer Schicht, bei Fotos und Notizen, im Rundgang und wenn du ihn selbst teilst. Fotos liegen dort, wo du sie hinzufügst: Rundgänge, Chat, Belege und Objekte.",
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
    // Auch Verträge, Rechnungen, Rundgänge und eigene Notizen gehören zur Auskunft (31.12.2026).
    const [contracts, invoices, walkthroughs, notes] = await Promise.all(["contracts", "invoices", "walks", "notes"].map((k) => listJson(`tmax/${k}/${enc(me.email)}/`)));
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
      contracts,
      invoices,
      walkthroughs,
      notes,
      marketProfile: market,
      marketPass: await getPass(me.email),
      staffData: await ownStaff(me),
      nelloMemory: (await listMemos(me.email)).map((m) => ({ text: m.text, at: m.at })),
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
    await cancelDeletion(me);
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
      const request = await requestDeletion(me, company);
      await recordAudit({
        actorEmail: me.email,
        actorName: me.name,
        targetEmail: me.email,
        action: "account.delete",
        summary: `Löschung von Konto und Firma „${company.name}" beantragt, Frist ${DELETION_DAYS} Tage.`,
      });
      return NextResponse.json({ ok: true, pending: true, dueBy: request.dueBy });
    }
    // Läuft noch eine Schicht, endete sie nie: die Firma hätte eine offene Zeit ohne Person.
    if ((await listJson<Shift>(`tmax/shifts/${enc(me.email)}/`)).some((s) => (s.status === "running" || s.status === "paused") && (s.companyId || me.companyId))) {
      return NextResponse.json({ error: "Deine Schicht läuft noch. Beende sie zuerst, dann kannst du dein Konto löschen.", reason: "running" }, { status: 409 });
    }
    // Was bleibt und was geht, steht in lib/konto-loeschen.
    const done = await deleteAccountData(me);
    await recordAudit({
      actorEmail: me.email,
      actorName: me.name,
      targetEmail: me.email,
      action: "account.delete",
      ...(me.companyId ? { companyId: me.companyId } : {}),
      summary: `Konto selbst gelöscht (${done.shiftsKept} Schichten bleiben bei der Firma, ${done.shiftsGone} eigene entfernt, ${done.notifications} Hinweise entfernt).`,
    });
    return NextResponse.json(
      { ok: true, kept: { shifts: done.shiftsKept, invoices: done.invoicesKept } },
      { headers: { "Set-Cookie": clearCookieHeader() } },
    );
  }

  return NextResponse.json({ error: "Das hat nicht geklappt. Bitte aktualisiere die App und versuche es noch einmal." }, { status: 400 });
}
