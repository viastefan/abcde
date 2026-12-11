import { randomUUID } from "node:crypto";
import { findUser, hashPassword, saveUser } from "./auth";
import { companyOfOwner, createCompany } from "./company";
import { putJson } from "./store";
import type { Shift, StoredUser, Task } from "./types";

/**
 * Demo-Konto (Konto-Vorschau vom ersten Screen): Feste Beispiel-Daten —
 * Firma, zwei Mitarbeiter, zwei Objekte, Schichten (eine läuft), Aufgaben.
 * Alle Adressen sind beispiel.de; die Firma trägt `demo: true`, damit
 * echte Aktionen nach außen (z. B. Mailversand) unterbleiben. Anlage ist
 * idempotent: vorhandene Demo-Nutzer werden wiederverwendet, Schichten
 * nur im leeren Zustand gesetzt.
 */
export const DEMO_ADMIN_EMAIL = "demo-admin@beispiel.de";
export const DEMO_WORKER_EMAIL = "demo-kerstin@beispiel.de";
const DEMO_MARCO_EMAIL = "demo-marco@beispiel.de";

const SITE_PRAXIS = { name: "Praxis Dr. Sommer", address: "Altstadt 12, 84028 Landshut", lat: 48.5442, lng: 12.1467 };
const SITE_BUERO = { name: "Büro am Stadtpark", address: "Am Stadtpark 3, 84028 Landshut", lat: 48.5398, lng: 12.1521 };

async function ensureUser(email: string, name: string, role: StoredUser["role"]): Promise<StoredUser> {
  const existing = await findUser(email);
  if (existing) return existing;
  const user: StoredUser = {
    id: randomUUID(),
    name,
    email,
    passwordHash: await hashPassword(`demo-${randomUUID()}`),
    role,
    createdAt: new Date().toISOString(),
  } as StoredUser;
  await saveUser(user);
  return user;
}

export async function ensureDemoData(): Promise<{ admin: StoredUser; worker: StoredUser }> {
  const admin = await ensureUser(DEMO_ADMIN_EMAIL, "Demo Inhaber", "lead");
  const kerstin = await ensureUser(DEMO_WORKER_EMAIL, "Kerstin Beispiel", "solo");
  const marco = await ensureUser(DEMO_MARCO_EMAIL, "Marco Beispiel", "solo");

  let company = await companyOfOwner(admin.email);
  if (!company) company = await createCompany(admin, "Demo Reinigung GmbH");
  if (!company.demo || !(company.sites || []).length) {
    company = {
      ...company,
      demo: true,
      sites: [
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

  // Beispiel-Schichten nur setzen, wenn der Demo-Stundenzettel leer ist.
  const { listJson } = await import("./store");
  const existing = await listJson<Shift>(`tmax/shifts/${encodeURIComponent(DEMO_WORKER_EMAIL)}/`);
  if (!existing.length) {
    const now = Date.now();
    const at = (msAgo: number) => new Date(now - msAgo).toISOString();
    const geo = (lat: number, lng: number, msAgo: number) => ({ lat, lng, at: at(msAgo) });
    const kerstinShift: Shift = {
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
    const marcoShift: Shift = {
      id: randomUUID(),
      userEmail: DEMO_MARCO_EMAIL,
      status: "running",
      startAt: at(35 * 60 * 1000),
      startGeo: geo(SITE_BUERO.lat + 0.0001, SITE_BUERO.lng + 0.0001, 35 * 60 * 1000),
      breaks: [],
      label: SITE_BUERO.name,
      createdAt: at(35 * 60 * 1000),
    };
    await putJson(`tmax/shifts/${encodeURIComponent(DEMO_WORKER_EMAIL)}/${kerstinShift.id}.json`, kerstinShift);
    await putJson(`tmax/shifts/${encodeURIComponent(DEMO_MARCO_EMAIL)}/${marcoShift.id}.json`, marcoShift);

    const todayStr = new Date().toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });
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
    for (const t of tasks) await putJson(`tmax/tasks/${t.id}.json`, t);
  }

  return { admin, worker: kerstin };
}
