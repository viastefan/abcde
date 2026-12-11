import { randomUUID } from "node:crypto";
import { findUser, hashPassword, saveUser, verifyPassword } from "./auth";
import { companyOfOwner, createCompany } from "./company";
import { listJson, putJson } from "./store";
import type { Shift, StoredUser, Task } from "./types";

/**
 * Demo-Konto (Konto-Vorschau vom ersten Screen): Feste Beispiel-Daten —
 * Firma, zwei Mitarbeiter, zwei Objekte, Schichten (eine läuft), Aufgaben.
 * Alle Adressen sind beispiel.de; die Firma trägt `demo: true`, damit
 * echte Aktionen nach außen (z. B. Mailversand) unterbleiben.
 *
 * Die Demo-Nutzer haben ein FESTES, öffentliches Passwort (DEMO_PASSWORD),
 * damit der Zugang auch per normaler E-Mail-Anmeldung funktioniert —
 * kein Geheimnis, sondern ein reiner Beispiel-Zugang ohne echte Daten.
 *
 * Frische-Regel: Bei jedem Öffnen wird der Beispiel-Stand auf „heute"
 * gezogen — Kerstins erledigte Schicht und Marcos laufende Schicht
 * werden bei Bedarf neu für den aktuellen Tag angelegt (eine alte
 * laufende Schicht wird vorher sauber geschlossen), die Aufgaben
 * tragen das heutige Datum. So wirkt die Demo an jedem Tag lebendig,
 * statt auf dem Stand des ersten Anlegens einzufrieren.
 */
export const DEMO_ADMIN_EMAIL = "demo-admin@beispiel.de";
export const DEMO_WORKER_EMAIL = "demo-kerstin@beispiel.de";
const DEMO_MARCO_EMAIL = "demo-marco@beispiel.de";
/** Öffentliches Demo-Passwort (bewusst kein Geheimnis — Beispiel-Konto). */
export const DEMO_PASSWORD = "Demo2026";

const SITE_PRAXIS = { name: "Praxis Dr. Sommer", address: "Altstadt 12, 84028 Landshut", lat: 48.5442, lng: 12.1467 };
const SITE_BUERO = { name: "Büro am Stadtpark", address: "Am Stadtpark 3, 84028 Landshut", lat: 48.5398, lng: 12.1521 };

async function ensureUser(email: string, name: string, role: StoredUser["role"]): Promise<StoredUser> {
  const existing = await findUser(email);
  if (existing) {
    // Festes Demo-Passwort durchsetzen (ältere Demo-Nutzer hatten ein
    // zufälliges Passwort, mit dem sich niemand anmelden konnte).
    if (!(await verifyPassword(DEMO_PASSWORD, existing.passwordHash))) {
      existing.passwordHash = await hashPassword(DEMO_PASSWORD);
      await saveUser(existing);
    }
    return existing;
  }
  const user: StoredUser = {
    id: randomUUID(),
    name,
    email,
    passwordHash: await hashPassword(DEMO_PASSWORD),
    role,
    createdAt: new Date().toISOString(),
  } as StoredUser;
  await saveUser(user);
  return user;
}

const berlinDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

export async function ensureDemoData(): Promise<{ admin: StoredUser; worker: StoredUser }> {
  const admin = await ensureUser(DEMO_ADMIN_EMAIL, "Demo Inhaber", "lead");
  const kerstin = await ensureUser(DEMO_WORKER_EMAIL, "Kerstin Beispiel", "solo");
  const marco = await ensureUser(DEMO_MARCO_EMAIL, "Marco Beispiel", "solo");

  let company = await companyOfOwner(admin.email);
  if (!company) company = await createCompany(admin, "Demo Reinigung GmbH");
  if (!company.demo || !(company.sites || []).length || !company.industry) {
    company = {
      ...company,
      demo: true,
      // Die Demo-Firma ist ein Reinigungsbetrieb — die Branche gehört
      // dazu (u. a. für die Rollen-Badges: „Putzfee" statt
      // „Mitarbeiter", Ansage Stefan, 11.12.2026).
      industry: "Reinigung",
      sites: (company.sites || []).length
        ? company.sites
        : [
            { id: randomUUID(), ...SITE_PRAXIS, radiusM: 200, clientEmail: "kunde@beispiel.de" },
            { id: randomUUID(), ...SITE_BUERO, radiusM: 200 },
          ],
    };
    await putJson(`tmax/companies/${company.id}.json`, company);
  }

  for (const w of [kerstin, marco]) {
    if (w.companyId !== company.id) {
      w.companyId = company.id;
      w.memberRole = "worker";
      await saveUser(w);
    }
  }

  const now = Date.now();
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();
  const geo = (lat: number, lng: number, msAgo: number) => ({ lat, lng, at: at(msAgo) });
  const todayStr = berlinDate(new Date(now));
  const writes: Promise<unknown>[] = [];

  // Kerstin: erledigte Schicht — neu anlegen, wenn keine frische existiert
  // (keine Schicht in den letzten 20 Stunden begonnen).
  const kerstinShifts = await listJson<Shift>(`tmax/shifts/${encodeURIComponent(DEMO_WORKER_EMAIL)}/`);
  const kerstinFresh = kerstinShifts.some((s) => now - new Date(s.startAt).getTime() < 20 * 3600 * 1000);
  if (!kerstinFresh) {
    const shift: Shift = {
      id: randomUUID(),
      userEmail: DEMO_WORKER_EMAIL,
      status: "done",
      startAt: at(5 * 3600 * 1000),
      endAt: at(1 * 3600 * 1000),
      startGeo: geo(SITE_PRAXIS.lat + 0.0002, SITE_PRAXIS.lng + 0.0001, 5 * 3600 * 1000),
      endGeo: geo(SITE_PRAXIS.lat + 0.0002, SITE_PRAXIS.lng + 0.0002, 1 * 3600 * 1000),
      breaks: [{ id: randomUUID(), startAt: at(3 * 3600 * 1000), endAt: at(2.5 * 3600 * 1000) }],
      label: SITE_PRAXIS.name,
      createdAt: at(5 * 3600 * 1000),
    };
    writes.push(putJson(`tmax/shifts/${encodeURIComponent(DEMO_WORKER_EMAIL)}/${shift.id}.json`, shift));
  }

  // Marco: genau eine laufende Schicht — eine alte (älter als 6 Stunden)
  // wird geschlossen, fehlt sie, startet eine frische vor 35 Minuten.
  const marcoShifts = await listJson<Shift>(`tmax/shifts/${encodeURIComponent(DEMO_MARCO_EMAIL)}/`);
  const running = marcoShifts.find((s) => s.status === "running");
  if (running && now - new Date(running.startAt).getTime() > 6 * 3600 * 1000) {
    const endMs = new Date(running.startAt).getTime() + 4 * 3600 * 1000;
    const closed: Shift = {
      ...running,
      status: "done",
      endAt: new Date(endMs).toISOString(),
      endGeo: { lat: SITE_BUERO.lat + 0.0002, lng: SITE_BUERO.lng + 0.0001, at: new Date(endMs).toISOString() },
    };
    writes.push(putJson(`tmax/shifts/${encodeURIComponent(DEMO_MARCO_EMAIL)}/${closed.id}.json`, closed));
  }
  if (!running || now - new Date(running.startAt).getTime() > 6 * 3600 * 1000) {
    const shift: Shift = {
      id: randomUUID(),
      userEmail: DEMO_MARCO_EMAIL,
      status: "running",
      startAt: at(35 * 60 * 1000),
      startGeo: geo(SITE_BUERO.lat + 0.0001, SITE_BUERO.lng + 0.0001, 35 * 60 * 1000),
      breaks: [],
      label: SITE_BUERO.name,
      createdAt: at(35 * 60 * 1000),
    };
    writes.push(putJson(`tmax/shifts/${encodeURIComponent(DEMO_MARCO_EMAIL)}/${shift.id}.json`, shift));
  }

  // Aufgaben für heute — nur anlegen, wenn für heute noch keine existieren.
  const allTasks = await listJson<Task>(`tmax/tasks/`);
  const hasTodayTasks = allTasks.some((t) => t.companyId === company.id && t.date === todayStr);
  if (!hasTodayTasks) {
    const tasks: Task[] = [
      {
        id: randomUUID(),
        companyId: company.id,
        title: "Wartezimmer + Empfang reinigen",
        forEmail: DEMO_WORKER_EMAIL,
        createdBy: DEMO_ADMIN_EMAIL,
        siteName: SITE_PRAXIS.name,
        date: todayStr,
        areas: [
          { id: randomUUID(), label: "Wartezimmer", icon: "fenster", done: true },
          { id: randomUUID(), label: "Empfang", icon: "fenster", done: false },
        ],
        createdAt: at(2 * 3600 * 1000),
      },
      {
        id: randomUUID(),
        companyId: company.id,
        title: "Konferenzraum vorbereiten",
        forEmail: DEMO_MARCO_EMAIL,
        createdBy: DEMO_ADMIN_EMAIL,
        siteName: SITE_BUERO.name,
        date: todayStr,
        areas: [{ id: randomUUID(), label: "Konferenzraum", icon: "fenster", done: false }],
        createdAt: at(1 * 3600 * 1000),
      },
    ];
    for (const t of tasks) writes.push(putJson(`tmax/tasks/${t.id}.json`, t));
  }

  await Promise.all(writes);
  return { admin, worker: kerstin };
}
