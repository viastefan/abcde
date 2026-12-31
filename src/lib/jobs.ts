/**
 * Hintergrund-Jobs (Bündel 7 — Backend-Ausbau).
 *
 * Vorher entstanden Putzplan-Einsätze nur, wenn ein Admin die Übersicht
 * öffnete, und fehlgeschlagene Mails blieben liegen. Dieser Lauf macht
 * alles fällig Werdende ohne Nutzer-Aktion, idempotent und in einem
 * Rutsch — aufrufbar über den geschützten Endpunkt /api/jobs/run
 * (Vercel Cron) oder manuell vom Admin-Systemstatus aus.
 *
 * Schritte: Speicher-Selbsttest → Versions-Migration des Bestands →
 * Plan-Materialisierung für ALLE Firmen → Mail-Warteschlange →
 * abgelaufene vorläufige Zugänge schließen → abgelaufene Einladungen
 * aufräumen → gesendete Mails nach 30 Tagen löschen. Der Bericht wird
 * als Datensatz abgelegt (tmax/meta/lastjob.json) und im
 * Admin-Systemstatus angezeigt — ohne Geheimnisse, nur Zähler.
 */
import { endExpired, syncSeats } from "./billing";
import { clearLegacyAccessFields, hasLegacyAccessFields } from "./access";
import { saveUser } from "./auth";
import { listCompanies } from "./company";
import { isDemoMail } from "./demo-room";
import { cleanupMailQueue, processMailQueue } from "./mailqueue";
import { materializeCompanyPlans } from "./plans";
import { getJson, listJson, putJson, deleteJson, migrateRecordVersions, storeSelfTest } from "./store";
import type { CompanyInvite, StoredUser } from "./types";

export type JobReport = {
  at: string;
  durationMs: number;
  selfTest: { ok: boolean; detail: string };
  migratedRecords: number;
  companiesScanned: number;
  mail: { processed: number; sent: number; failed: number };
  expiredAccessCleared: number;
  expiredInvitesRemoved: number;
  mailCleaned: number;
  /** Geräte mit neu gemeldeter fälliger Wartung (Bündel 10). */
  deviceDueNotified: number;
  /** Schicht-Erinnerungen (Feature-Paket 16:30 Uhr, Web-Push). */
  shiftRemindersSent: number;
  /** Stille Wache: gemeldete nicht angetretene Einsätze und vergessenes Ausstempeln. */
  silentWatch?: { noshow: number; forgot: number };
  /** Erinnerungen an offene Löschanträge. */
  deletionsReminded?: number;
  errors: string[];
};

const LAST_JOB_PATH = "tmax/meta/lastjob.json";
const USER_PREFIX = "tmax/users/";
const INVITE_PREFIX = "tmax/invites/";

export async function lastJobReport(): Promise<JobReport | null> {
  return getJson<JobReport>(LAST_JOB_PATH);
}

export async function runBackgroundJobs(): Promise<JobReport> {
  const started = Date.now();
  const errors: string[] = [];
  const guard = async <T>(label: string, fn: () => Promise<T>, fallback: T): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      errors.push(`${label}: ${err instanceof Error ? err.message : "Fehler"}`);
      console.error(`[jobs] ${label} fehlgeschlagen`, err);
      return fallback;
    }
  };

  const selfTest = await guard("selftest", () => storeSelfTest(), {
    ok: false,
    detail: "Selbsttest nicht ausführbar.",
  });

  const migratedRecords = await guard(
    "migration",
    () => migrateRecordVersions(["tmax/companies/", USER_PREFIX]),
    0,
  );

  // Plan-Materialisierung für alle Firmen — idempotent (planId-Sets in
  // plans.ts verhindern Duplikate; genehmigte Abwesenheiten blocken).
  // Demo-Räume bleiben außen vor (28.12.2026): Sie waren 12 von 13 Firmen und kosteten je Lauf rund 2.500 Zugriffe, 96-mal am Tag.
  const companies = (await guard("companies", () => listCompanies(), [])).filter((c) => !c.demo);
  for (const company of companies) {
    await guard(`materialize:${company.id}`, () => materializeCompanyPlans(company.id), undefined);
    await guard(`service-due:${company.id}`, async () => (await import("./service-scan")).notifyDue(company), 0);
    await guard(`autoweek:${company.id}`, async () => (await import("./autopilot")).autoWeek(company), false);
    await guard(`ansagen:${company.id}`, async () => (await import("./announcements")).sendDue(company.id), 0);
    await guard(`versicherung:${company.id}`, async () => (await import("./staff")).policyDue(company), 0);
    if (company.garantie) await guard(`garantie:${company.id}`, async () => (await import("./garantie")).garantieHinweis(company), false);
    if (company.billing?.subscriptionId) await guard(`seats:${company.id}`, () => syncSeats(company.id), undefined);
    if (company.appstore && !company.appstore.ended) await guard(`appstore-ende:${company.id}`, async () => { const a = await import("./appstore"); return a.appAktiv(company) ? false : a.appEnde(company); }, false);
    if (company.cancelEffectiveAt) await guard(`tarif-ende:${company.id}`, () => endExpired(company), false);
  }

  // Fertige Wünsche (lib/wuensche-live.ts) auf „Live" stellen und die Person benachrichtigen.
  await guard("wuensche-live", async () => (await import("./wuensche")).liveMelden(), 0);

  const mail = await guard("mailqueue", () => processMailQueue(20), { processed: 0, sent: 0, failed: 0 });

  // Alt-Zugänge aus der Passwort-Zeit bereinigen: vorläufige
  // Passwörter + Passwort-Zwang sind seit dem Code-Login wirkungslos
  // und fliegen aus den Datensätzen (Anmeldung läuft per E-Mail-Code).
  const expiredAccessCleared = await guard("access-cleanup", async () => {
    const users = await listJson<StoredUser>(USER_PREFIX);
    let cleared = 0;
    for (const user of users) {
      if (hasLegacyAccessFields(user)) {
        await saveUser(clearLegacyAccessFields(user));
        cleared += 1;
      }
    }
    return cleared;
  }, 0);

  // Abgelaufene Einladungs-Links entfernen (Token gilt 14 Tage).
  const expiredInvitesRemoved = await guard("invite-cleanup", async () => {
    const invites = await listJson<CompanyInvite>(INVITE_PREFIX);
    let removed = 0;
    for (const invite of invites) {
      if (invite.expiresAt && new Date(invite.expiresAt).getTime() < Date.now() && !invite.revokedAt) {
        await deleteJson(`tmax/invites/${invite.token}.json`);
        removed += 1;
      }
    }
    return removed;
  }, 0);

  const mailCleaned = await guard("mail-cleanup", () => cleanupMailQueue(), 0);

  // Fällige Geräte-Wartungen (Bündel 10): Hinweis an den Firmen-Inhaber,
  // wenn eine Wartung überfällig ist oder in ≤ 3 Tagen ansteht. Dedupe
  // über lastDueNotifiedAt (7 Tage Ruhe pro Gerät).
  const deviceDueNotified = await guard("device-due", async () => {
    const { devicePath, listDevices } = await import("./devices");
    const { notifyUser } = await import("./notify");
    const { deviceDueState } = await import("./types");
    const now = new Date();
    const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const soon = new Date(`${todayStr}T12:00:00`);
    soon.setDate(soon.getDate() + 3);
    const soonStr = `${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`;
    let notified = 0;
    for (const company of companies) {
      for (const device of await listDevices(company.id)) {
        if (!device.maintenanceDate) continue;
        const due = deviceDueState(device, todayStr);
        if (!(due === "faellig" || device.maintenanceDate <= soonStr)) continue;
        const last = device.lastDueNotifiedAt ? new Date(device.lastDueNotifiedAt).getTime() : 0;
        if (Date.now() - last < 7 * 24 * 60 * 60 * 1000) continue;
        await notifyUser({
          userEmail: company.ownerEmail,
          companyId: company.id,
          kind: "device.due",
          title: due === "faellig" ? "Wartung überfällig" : "Wartung steht an",
          body: `${device.name}${device.siteName ? ` (${device.siteName})` : ""} — Wartung am ${device.maintenanceDate.split("-").reverse().join(".")}.`,
        });
        await putJson(devicePath(company.id, device.id), {
          ...device,
          lastDueNotifiedAt: new Date().toISOString(),
        });
        notified += 1;
      }
    }
    return notified;
  }, 0);

  // Schicht-Erinnerungen (Feature-Paket 16:30 Uhr): Läuft alle
  // 15 Minuten über den Vercel-Cron. Wer in den nächsten 75 Minuten
  // eine Schicht beginnt (Europe/Berlin), bekommt EINMAL eine
  // Erinnerung (In-App + Push über notifyUser; Dedupe-Marker im
  // Store, damit kein Spam entsteht).
  const shiftRemindersSent = await guard("shift-reminders", async () => {
    const { listEntries } = await import("./planning");
    const { notifyUser } = await import("./notify");
    const { getJson } = await import("./store");
    const parts = new Intl.DateTimeFormat("de-DE", {
      timeZone: "Europe/Berlin",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(new Date());
    const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
    const today = `${get("year")}-${get("month")}-${get("day")}`;
    const nowMin = Number(get("hour")) * 60 + Number(get("minute"));
    const users = (await listJson<StoredUser>(USER_PREFIX)).filter((u) => !isDemoMail(u.email));
    let sent = 0;
    for (const user of users) {
      const entries = await listEntries(user.email).catch(() => []);
      for (const entry of entries) {
        if (entry.date !== today || entry.swapOffer) continue;
        const [eh, em] = entry.startTime.split(":").map(Number);
        const diff = eh * 60 + em - nowMin;
        if (diff <= 0 || diff > 75) continue;
        const markerPath = `tmax/meta/reminded-${entry.id}.json`;
        const seen = await getJson<{ at: string }>(markerPath).catch(() => null);
        if (seen) continue;
        await notifyUser({
          userEmail: user.email,
          kind: "shift.reminder",
          title: `Schicht um ${entry.startTime} Uhr`,
          body: `${entry.title}${entry.label ? `, ${entry.label}` : ""}. Start in ${diff} Minuten.`,
        });
        await putJson(markerPath, { at: new Date().toISOString() });
        sent += 1;
      }
    }
    return sent;
  }, 0);

  // Stille Wache (19.12.2026): nicht angetretene Einsätze an die Leitung, vergessenes Ausstempeln an die Person.
  const watch = await guard("silent-watch", async () => (await import("./silent-watch")).silentWatch(), { noshow: 0, forgot: 0 });

  // Löschanträge von Inhaberinnen: den Betreiber an die Frist erinnern (31.12.2026, vorher verstrich sie unbemerkt).
  const deletionsReminded = await guard("loeschantraege", async () => (await import("./konto-loeschen")).remindDeletions(), 0);

  const report: JobReport = {
    at: new Date().toISOString(),
    durationMs: Date.now() - started,
    selfTest,
    migratedRecords,
    companiesScanned: companies.length,
    mail,
    expiredAccessCleared,
    expiredInvitesRemoved,
    mailCleaned,
    deviceDueNotified,
    shiftRemindersSent,
    silentWatch: watch,
    deletionsReminded,
    errors,
  };
  await putJson(LAST_JOB_PATH, report);
  return report;
}
