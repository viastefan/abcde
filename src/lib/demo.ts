import { randomUUID } from "node:crypto";
import { findUser, hashPassword, saveUser, verifyPassword, forgetDemo } from "./auth";
import { DEMO_ROOMS, demoAccounts, demoRoomOf } from "./demo-room";
import { DEMO_SITE_KITA, seedDemoWeek } from "./demo-week";
import { companyById, createCompany } from "./company";
import {
  ledgerPath,
  ledgerPrefix,
  listRewards,
  refreshTrophies,
  rewardPath,
  type CoinEntry,
  type CoinKind,
  type GameReward,
} from "./game";
import { deleteJson, getJson, listJson, listPaths, putJson, updateJson } from "./store";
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
/** Öffentliches Demo-Passwort (bewusst kein Geheimnis — Beispiel-Konto). */
export const DEMO_PASSWORD = "Demo2026";

const SITE_PRAXIS = { name: "Praxis Dr. Sommer", address: "Altstadt 12, 84028 Landshut", lat: 48.5442, lng: 12.1467 };
const SITE_BUERO = { name: "Büro am Stadtpark", address: "Am Stadtpark 3, 84028 Landshut", lat: 48.5398, lng: 12.1521 };

/**
 * Räume, die in dieser Anfrage gerade geleert wurden. Die Ablage liefert gelöschte Dateien noch für Sekunden
 * aus; wer direkt danach „gibt es das Konto schon?" fragt, bekommt das gelöschte zurück und legt nichts an.
 * So standen Demo-Räume live ohne Team da (22.12.2026). Für diese Räume wird deshalb ohne Nachsehen neu angelegt.
 */
const justWiped = new Set<string>();
const justWipedFree = new Set<string>();

async function ensureUser(email: string, name: string, role: StoredUser["role"], face = "", companyId = "", fresh = false): Promise<StoredUser> {
  const avatarUrl = face ? `/kugel/${face}.webp` : undefined; // Symbolbilder, Nachweis in public/kugel/CREDITS.md
  const existing = fresh ? null : await findUser(email);
  if (existing) {
    // Auch ein altes Beispielbild wird getauscht (22.12.2026: Porträts vor hellem, ruhigem Hintergrund), ein selbst gewähltes Foto bleibt.
    if (avatarUrl && (!existing.avatarUrl || (existing.avatarUrl.startsWith("/kugel/") && existing.avatarUrl !== avatarUrl))) await saveUser(Object.assign(existing, { avatarUrl }));
    // Passwortloser Zugang (11.12.2026): Demo-Konten brauchen kein
    // Passwort mehr — der Einstieg läuft über den Demo-Button
    // (eigene Demo-Sitzung). Ein vorhandener Alt-Hash bleibt ungenutzt.
    return existing;
  }
  const user: StoredUser = {
    id: randomUUID(),
    name,
    email,
    passwordHash: await hashPassword(DEMO_PASSWORD),
    role,
    ...(companyId ? { companyId, memberRole: "worker" as const } : {}),
    ...(avatarUrl ? { avatarUrl } : {}),
    lastLoginAt: new Date().toISOString(),
    createdAt: new Date().toISOString(),
  } as StoredUser;
  await saveUser(user);
  return user;
}

const berlinDate = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Europe/Berlin" });

const DEMO_SEED_TTL_MS = 2 * 3600 * 1000;

/**
 * Alt-Dopplungen der Demo-Schichten aufräumen (Nr. 152): gleiche
 * Person, gleicher Berliner Tag, gleiches Label, gleicher Status,
 * Starts < 15 Min. auseinander → alle bis auf die erste löschen.
 * Bei Marco zusätzlich: nur DIE eine jüngste laufende Schicht bleibt
 * offen, weitere laufende werden geschlossen. Legt nichts Neues an.
 */
async function cleanupDemoDuplicates(room = ""): Promise<void> {
  const { worker: DEMO_WORKER_EMAIL, marco: DEMO_MARCO_EMAIL } = demoAccounts(room);
  const dedupe = async (email: string): Promise<Shift[]> => {
    const list = await listJson<Shift>(`tmax/shifts/${encodeURIComponent(email)}/`);
    const sorted = [...list].sort((a, b) => a.startAt.localeCompare(b.startAt));
    const kept: Shift[] = [];
    const deletes: Promise<unknown>[] = [];
    for (const s of sorted) {
      const dup = kept.some(
        (k) =>
          k.status === s.status &&
          (k.label || "") === (s.label || "") &&
          berlinDate(new Date(k.startAt)) === berlinDate(new Date(s.startAt)) &&
          Math.abs(new Date(s.startAt).getTime() - new Date(k.startAt).getTime()) < 15 * 60 * 1000,
      );
      if (dup) deletes.push(deleteJson(`tmax/shifts/${encodeURIComponent(email)}/${s.id}.json`));
      else kept.push(s);
    }
    await Promise.all(deletes);
    return kept;
  };
  await dedupe(DEMO_WORKER_EMAIL);
  const marcoKept = await dedupe(DEMO_MARCO_EMAIL);
  const now = Date.now();
  const running = marcoKept
    .filter((s) => s.status === "running")
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
  const closes: Promise<unknown>[] = [];
  running.forEach((s, i) => {
    const tooOld = now - new Date(s.startAt).getTime() > 6 * 3600 * 1000;
    if (i === 0 && !tooOld) return;
    const endMs = new Date(s.startAt).getTime() + 4 * 3600 * 1000;
    closes.push(
      putJson(`tmax/shifts/${encodeURIComponent(DEMO_MARCO_EMAIL)}/${s.id}.json`, {
        ...s,
        status: "done",
        endAt: new Date(endMs).toISOString(),
        endGeo: { lat: SITE_BUERO.lat + 0.0002, lng: SITE_BUERO.lng + 0.0001, at: new Date(endMs).toISOString() },
      }),
    );
  });
  await Promise.all(closes);
}

export async function ensureDemoData(room = ""): Promise<{ admin: StoredUser; worker: StoredUser }> {
  const { admin: DEMO_ADMIN_EMAIL, worker: DEMO_WORKER_EMAIL, marco: DEMO_MARCO_EMAIL, lena: DEMO_LENA_EMAIL, pointer: DEMO_POINTER_PATH } = demoAccounts(room);
  // SCHNELLPFAD (Bug-Fix, Stefan, 11.12.2026, 16:06 Uhr — „Demo
  // starten ist ewig langsam"): Der volle Seed unten scannt bei JEDEM
  // Aufruf Firmen, Schichten, Aufgaben, Coin-Konto und Prämien über
  // viele Speicher-Roundtrips — das dauerte live viele Sekunden.
  // Jetzt: Zeiger-Datensatz + Seed-Zeitstempel an der Firma. Ist der
  // letzte volle Seed jünger als 2 Stunden, reichen drei gezielte
  // Lesezugriffe (Zeiger, Firma, zwei Nutzer). Der Seed selbst ist
  // tagesaktuell angelegt (Schichten relativ zu „jetzt"), innerhalb
  // des TTL-Fensters bleiben die Zeiten plausibel.
  const fresh = Boolean(room) && justWiped.delete(room);
  const [adminProbe, kerstinProbe, pointer] = fresh
    ? [null, null, null]
    : await Promise.all([
        findUser(DEMO_ADMIN_EMAIL),
        findUser(DEMO_WORKER_EMAIL),
        getJson<{ companyId: string; seededAt: string }>(DEMO_POINTER_PATH),
      ]);
  // Schnellpfad nur, wenn die Mitarbeiterin wirklich zu dieser Firma gehört. Sonst repariert der volle Weg unten die Zuordnung.
  if (adminProbe && kerstinProbe && pointer?.companyId && pointer.seededAt && kerstinProbe.companyId === pointer.companyId) {
    const fresh = Date.now() - new Date(pointer.seededAt).getTime() < DEMO_SEED_TTL_MS;
    if (fresh) {
      const seededCompany = await companyById(pointer.companyId);
      if (seededCompany?.demo) {
        // Auch im Schnellpfad: Alt-Dopplungen aus parallelen Seeds
        // aufräumen (Nr. 152) — sonst blieben sie bis zum nächsten
        // Voll-Seed (max. 2 h) sichtbar. Nur Löschen/Schließen,
        // nichts Neues anlegen.
        await cleanupDemoDuplicates(room).catch(() => undefined);
        return { admin: adminProbe, worker: kerstinProbe };
      }
    }
  }

  // Alles gleich beim ersten Schreiben vollständig (16.12.2026): wird eine Datei kurz
  // nach dem Anlegen überschrieben, liefert die Ablage für Sekunden noch die alte,
  // und die Demo stand ohne Firma und ohne Objekte da.
  const admin = await ensureUser(DEMO_ADMIN_EMAIL, room ? "Petra Beispiel" : "Demo Inhaber", "lead", "p03", "", fresh);
  let company = await createCompany(admin, "Demo Reinigung GmbH", {
    demo: true,
    industry: "Reinigung",
    ...(room ? { tarif: "ultra" as const } : {}),
    sites: [
      { id: randomUUID(), ...SITE_PRAXIS, radiusM: 200, clientEmail: "kunde@beispiel.de" },
      { id: randomUUID(), ...SITE_BUERO, radiusM: 200 },
      { id: randomUUID(), ...DEMO_SITE_KITA, radiusM: 200 },
    ],
  }, fresh);
  const [kerstin, marco, lena] = await Promise.all([
    ensureUser(DEMO_WORKER_EMAIL, "Kerstin Beispiel", "solo", "p19", company.id, fresh),
    ensureUser(DEMO_MARCO_EMAIL, "Marco Beispiel", "solo", "p14", company.id, fresh),
    ensureUser(DEMO_LENA_EMAIL, "Lena Beispiel", "solo", "p11", company.id, fresh),
  ]);

  if (!company.demo || !(company.sites || []).length || !company.industry) {
    company = {
      ...company,
      demo: true,
      // Die Demo-Firma ist ein Reinigungsbetrieb — die Branche gehört
      // dazu (u. a. für die Rollen-Badges: „Putzfee" statt
      // „Mitarbeiter", Ansage Stefan, 11.12.2026).
      industry: "Reinigung",
      // In den Räumen ist alles freigeschaltet, sonst probiert man nur die Hälfte.
      ...(room ? { tarif: "ultra" as const } : {}),
      sites: (company.sites || []).length
        ? company.sites
        : [
            { id: randomUUID(), ...SITE_PRAXIS, radiusM: 200, clientEmail: "kunde@beispiel.de" },
            { id: randomUUID(), ...SITE_BUERO, radiusM: 200 },
            { id: randomUUID(), ...DEMO_SITE_KITA, radiusM: 200 },
          ],
    };
    await putJson(`tmax/companies/${company.id}.json`, company);
  }

  const firm = company;
  await Promise.all([kerstin, marco, lena].filter((w) => w.companyId !== firm.id).map((w) => {
    w.companyId = firm.id;
    w.memberRole = "worker";
    return saveUser(w);
  }));

  const now = Date.now();
  const at = (msAgo: number) => new Date(now - msAgo).toISOString();
  const geo = (lat: number, lng: number, msAgo: number) => ({ lat, lng, at: at(msAgo) });
  const todayStr = berlinDate(new Date(now));
  const writes: Promise<unknown>[] = [];

  // Schicht-Dopplungen aufräumen (Bug-Fix, Stefan, 11.12.2026, Nr. 152:
  // „Dieselbe Zeile 3× in Plan · Ist"): Parallele Demo-Starts legten
  // früher je eine Schicht mit Zufalls-ID an — bei verzögerter
  // Sichtbarkeit im Speicher entstanden so identische Schichten mehrfach.
  // Jetzt: feste IDs je Tag (Überschreiben statt Anhäufen) + hier das
  // Aufräumen bereits entstandener Doppel: gleiche Person, gleicher Tag,
  // gleiches Objekt, Start max. 15 Min. auseinander → nur die erste bleibt.
  const dedupeShifts = (list: Shift[], email: string): Shift[] => {
    const sorted = [...list].sort((a, b) => a.startAt.localeCompare(b.startAt));
    const kept: Shift[] = [];
    for (const s of sorted) {
      const dup = kept.some(
        (k) =>
          k.status === s.status &&
          (k.label || "") === (s.label || "") &&
          berlinDate(new Date(k.startAt)) === berlinDate(new Date(s.startAt)) &&
          Math.abs(new Date(s.startAt).getTime() - new Date(k.startAt).getTime()) < 15 * 60 * 1000,
      );
      if (dup) writes.push(deleteJson(`tmax/shifts/${encodeURIComponent(email)}/${s.id}.json`));
      else kept.push(s);
    }
    return kept;
  };

  // Kerstin: erledigte Schicht — neu anlegen, wenn keine frische existiert
  // (keine Schicht in den letzten 20 Stunden begonnen). Feste ID je Tag:
  // parallele Seeds schreiben denselben Datensatz statt Duplikate.
  const kerstinShifts = dedupeShifts(
    await listJson<Shift>(`tmax/shifts/${encodeURIComponent(DEMO_WORKER_EMAIL)}/`),
    DEMO_WORKER_EMAIL,
  );
  const kerstinFresh = kerstinShifts.some((s) => now - new Date(s.startAt).getTime() < 20 * 3600 * 1000);
  if (!kerstinFresh) {
    const shift: Shift = {
      id: `demo-shift-kerstin-${todayStr}`,
      userEmail: DEMO_WORKER_EMAIL,
      status: "done",
      startAt: at(5 * 3600 * 1000),
      endAt: at(1 * 3600 * 1000),
      startGeo: geo(SITE_PRAXIS.lat + 0.0002, SITE_PRAXIS.lng + 0.0001, 5 * 3600 * 1000),
      endGeo: geo(SITE_PRAXIS.lat + 0.0002, SITE_PRAXIS.lng + 0.0002, 1 * 3600 * 1000),
      breaks: [{ id: `demo-break-kerstin-${todayStr}`, startAt: at(3 * 3600 * 1000), endAt: at(2.5 * 3600 * 1000) }],
      label: SITE_PRAXIS.name,
      createdAt: at(5 * 3600 * 1000),
    };
    writes.push(putJson(`tmax/shifts/${encodeURIComponent(DEMO_WORKER_EMAIL)}/${shift.id}.json`, shift));
  }

  // Marco: genau eine laufende Schicht — alte (älter als 6 Stunden)
  // werden geschlossen, überzählige laufende ebenfalls; fehlt sie,
  // startet eine frische vor 35 Minuten (feste ID je Tag, s. oben).
  const marcoShifts = dedupeShifts(
    await listJson<Shift>(`tmax/shifts/${encodeURIComponent(DEMO_MARCO_EMAIL)}/`),
    DEMO_MARCO_EMAIL,
  );
  const marcoPath = (id: string) => `tmax/shifts/${encodeURIComponent(DEMO_MARCO_EMAIL)}/${id}.json`;
  const closeShift = (s: Shift): Shift => {
    const endMs = new Date(s.startAt).getTime() + 4 * 3600 * 1000;
    return {
      ...s,
      status: "done",
      endAt: new Date(endMs).toISOString(),
      endGeo: { lat: SITE_BUERO.lat + 0.0002, lng: SITE_BUERO.lng + 0.0001, at: new Date(endMs).toISOString() },
    };
  };
  const runningList = marcoShifts
    .filter((s) => s.status === "running")
    .sort((a, b) => b.startAt.localeCompare(a.startAt));
  let running: Shift | undefined;
  for (const s of runningList) {
    const tooOld = now - new Date(s.startAt).getTime() > 6 * 3600 * 1000;
    if (!running && !tooOld) running = s;
    else writes.push(putJson(marcoPath(s.id), closeShift(s)));
  }
  if (!running) {
    const shift: Shift = {
      id: `demo-shift-marco-${todayStr}`,
      userEmail: DEMO_MARCO_EMAIL,
      status: "running",
      startAt: at(35 * 60 * 1000),
      startGeo: geo(SITE_BUERO.lat + 0.0001, SITE_BUERO.lng + 0.0001, 35 * 60 * 1000),
      breaks: [],
      label: SITE_BUERO.name,
      createdAt: at(35 * 60 * 1000),
    };
    writes.push(putJson(marcoPath(shift.id), shift));
  }

  // Aufgaben für heute — sprechende, UNTERSCHIEDLICHE Titel je Objekt und
  // Bereich (Stefan, 11.12.2026: früher trugen die Einträge fast identische
  // Bereichs-Summen-Titel und wirkten wie Duplikate). Frische-Regel: Fehlt
  // der heutige Satz oder stammt er noch aus dem alten Seed (Titel-Menge
  // weicht ab) und ist nichts davon angefasst, wird er ersetzt — was ein
  // Demo-Besucher schon abgehakt hat, bleibt unangetastet stehen.
  const DEMO_TASKS: { title: string; forEmail: string; site: typeof SITE_PRAXIS; areas: { label: string; icon: string; done: boolean }[] }[] = [
    {
      title: "Wartezimmer + Empfang reinigen",
      forEmail: DEMO_WORKER_EMAIL,
      site: SITE_PRAXIS,
      areas: [
        { label: "Wartezimmer", icon: "fenster", done: true },
        { label: "Empfang", icon: "buero", done: false },
        { label: "Sanitär", icon: "waschbecken", done: false },
      ],
    },
    {
      title: "Behandlungsräume wischen + desinfizieren",
      forEmail: DEMO_WORKER_EMAIL,
      site: SITE_PRAXIS,
      areas: [
        { label: "Behandlungsraum 1", icon: "spiegel", done: false },
        { label: "Behandlungsraum 2", icon: "spiegel", done: false },
      ],
    },
    {
      title: "Konferenzraum für den Kundentermin vorbereiten",
      forEmail: DEMO_MARCO_EMAIL,
      site: SITE_BUERO,
      areas: [
        { label: "Konferenzraum", icon: "buero", done: false },
        { label: "Küche", icon: "kueche", done: false },
      ],
    },
    {
      title: "Büros + Flur saugen und wischen",
      forEmail: DEMO_MARCO_EMAIL,
      site: SITE_BUERO,
      areas: [
        { label: "Großraumbüro", icon: "boden", done: false },
        { label: "Flur + Treppe", icon: "treppe", done: false },
        { label: "Müll rausbringen", icon: "muell", done: false },
      ],
    },
  ];
  const allTasks = await listJson<Task>(`tmax/tasks/`);
  const todays = allTasks.filter((t) => t.companyId === company.id && t.date === todayStr);
  const canonical = DEMO_TASKS.map((t) => t.title);
  const setMatches =
    todays.length === canonical.length && canonical.every((title) => todays.some((t) => t.title === title));
  const anyTouched = todays.some((t) => t.completedAt || t.areas.some((a) => a.done && t.title !== canonical[0]));
  if (!setMatches && !anyTouched) {
    for (const t of todays) writes.push(deleteJson(`tmax/tasks/${t.id}.json`));
    DEMO_TASKS.forEach((tpl, i) => {
      const task: Task = {
        id: `demo-aufgabe-${company.id.slice(0, 8)}-${todayStr}-${i}`,
        companyId: company.id,
        title: tpl.title,
        forEmail: tpl.forEmail,
        createdBy: DEMO_ADMIN_EMAIL,
        siteName: tpl.site.name,
        date: todayStr,
        areas: tpl.areas.map((a) => ({ id: randomUUID(), label: a.label, icon: a.icon, done: a.done })),
        createdAt: at((2 - i * 0.25) * 3600 * 1000),
      };
      writes.push(putJson(`tmax/tasks/${task.id}.json`, task));
    });
  }

  // Gamification-Demo (Stefan, 11.12.2026): Kerstin startet mit
  // sichtbarem Fortschritt — Coin-Buchungen der letzten zwei Wochen
  // (feste IDs → idempotent, kein Doppel-Seed), daraus ergeben sich
  // Level 3 „Routinier", 4 Pokale und der Wochen-Bonus ehrlich aus den
  // Regeln in lib/game.ts. Dazu zwei Prämien der Demo-Firma, damit
  // auch das Einlösen in der Demo funktioniert.
  const existingLedger = await listJson<CoinEntry>(ledgerPrefix(company.id, DEMO_WORKER_EMAIL));
  if (!existingLedger.length) {
    const day = 24 * 3600 * 1000;
    const seed: { kind: CoinKind; coins: number; reason: string; daysAgo: number }[] = [];
    // 11 Schichten in den letzten 13 Tagen — 5 davon in der Vorwoche
    // (Mo–Fr relativ zu heute grob angenähert: Tage 8–12) → Starke Woche.
    for (let i = 0; i < 11; i++) {
      seed.push({ kind: "schicht", coins: 10, reason: "Schicht abgeschlossen — starke Arbeit!", daysAgo: 12 - i });
    }
    for (let i = 0; i < 6; i++) {
      seed.push({ kind: "puenktlich", coins: 5, reason: "Pünktlich gestartet — weiter so!", daysAgo: 11 - i * 2 });
    }
    for (let i = 0; i < 14; i++) {
      seed.push({ kind: "aufgabe", coins: 8, reason: "Aufgabe erledigt", daysAgo: Math.max(1, 12 - Math.floor(i / 2)) });
    }
    for (let i = 0; i < 3; i++) {
      seed.push({ kind: "rundgang", coins: 12, reason: "Rundgang dokumentiert — danke fürs genaue Hinsehen!", daysAgo: 10 - i * 3 });
    }
    seed.push({ kind: "woche", coins: 25, reason: "Starke Woche — 5 Schichten geschafft!", daysAgo: 8 });
    seed.forEach((e, i) => {
      const entry: CoinEntry = {
        id: `demo-coin-${i + 1}`,
        companyId: company.id,
        userEmail: DEMO_WORKER_EMAIL,
        kind: e.kind,
        coins: e.coins,
        reason: e.reason,
        refId: `demo-seed-${i + 1}`,
        at: at(e.daysAgo * day + (i % 5) * 3600 * 1000),
      };
      writes.push(putJson(ledgerPath(company.id, DEMO_WORKER_EMAIL, entry.id), entry));
    });
    const entries = seed.map((e, i) => ({
      id: `demo-coin-${i + 1}`,
      companyId: company.id,
      userEmail: DEMO_WORKER_EMAIL,
      kind: e.kind,
      coins: e.coins,
      reason: e.reason,
      refId: `demo-seed-${i + 1}`,
      at: at(e.daysAgo * day + (i % 5) * 3600 * 1000),
    })) as CoinEntry[];
    await refreshTrophies(company.id, DEMO_WORKER_EMAIL, entries);
  }
  const existingRewards = await listRewards(company.id);
  if (!existingRewards.length) {
    const rewards: GameReward[] = [
      {
        id: "demo-reward-pause",
        companyId: company.id,
        title: "Extra-Pause: 30 Minuten",
        description: "Einmalig 30 Minuten mehr Pause an einem Tag deiner Wahl.",
        cost: 120,
        active: true,
        createdBy: DEMO_ADMIN_EMAIL,
        createdAt: at(6 * 24 * 3600 * 1000),
      },
      {
        id: "demo-reward-gutschein",
        companyId: company.id,
        title: "Gutschein 10 €",
        description: "Ein 10-€-Gutschein deiner Wahl — sprich deinen Admin an.",
        cost: 300,
        active: true,
        createdBy: DEMO_ADMIN_EMAIL,
        createdAt: at(6 * 24 * 3600 * 1000),
      },
    ];
    for (const r of rewards) writes.push(putJson(rewardPath(company.id, r.id), r));
  }

  // Seed-Zeitstempel + Zeiger für den Schnellpfad oben setzen.
  const seededAt = new Date().toISOString();
  writes.push(putJson(`tmax/companies/${company.id}.json`, { ...company, demoSeededAt: seededAt }));
  writes.push(putJson(DEMO_POINTER_PATH, { companyId: company.id, seededAt }));

  // Plan, Antrag und Nachrichten einmal je Tag auffrischen.
  if (!pointer || pointer.seededAt.slice(0, 10) !== seededAt.slice(0, 10)) writes.push(seedDemoWeek(company, room, lena));
  await Promise.all(writes);
  return { admin, worker: kerstin };
}

/** Beispiel-Konto für den Marktplatz: selbstständig, ohne Firma. */
export async function ensureDemoFree(room = ""): Promise<StoredUser> {
  const user = await ensureUser(demoAccounts(room).free, "Alex Beispiel", "solo", "p22", "", Boolean(room) && justWipedFree.delete(room));
  if (user.freelance) return user;
  const next = { ...user, freelance: true };
  await saveUser(next);
  return next;
}

/* ── Räume ──────────────────────────────────────────────────────────────
   Zwölf Räume, reihum vergeben. Fertig vorbereitete gehen sofort raus, der
   nächste wird danach im Hintergrund geleert und neu gefüllt. Sind alle
   belegt, teilt man sich den, der am längsten nicht vergeben wurde. */
type Room = { room: string; usedAt: number; ready?: boolean; busy?: number };
const roomPath = (room: string) => `tmax/demo/room-${room}.json`;
const ROOM_MS = 2 * 3600_000;

const rooms = async (): Promise<Room[]> => Promise.all(DEMO_ROOMS.map(async (room) => (await getJson<Room>(roomPath(room))) || { room, usedAt: 0 }));
const pick = (list: Room[]) => list.map((r) => ({ r, k: r.usedAt + Math.random() })).sort((a, b) => a.k - b.k)[0]?.r;

export async function claimDemoRoom(): Promise<string> {
  const all = await rooms();
  // Ein fertiger Raum geht an genau einen Besucher, auch wenn zwei gleichzeitig kommen.
  for (const r of all.filter((x) => x.ready).sort(() => Math.random() - 0.5)) {
    let won = false;
    await updateJson<Room>(roomPath(r.room), (cur) => ((won = Boolean(cur?.ready)) ? { room: r.room, usedAt: Date.now() } : undefined));
    if (won) return r.room;
  }
  // Keiner fertig: den am längsten unbenutzten nehmen. Auch hier gewinnt genau einer,
  // sonst landen zwei Besucher im selben Raum und stören einander.
  const free = all.filter((r) => !r.busy || Date.now() - r.busy > 120_000).sort((a, b) => a.usedAt - b.usedAt);
  let got: Room | undefined;
  for (const r of free) {
    let won = false;
    await updateJson<Room>(roomPath(r.room), (cur) => ((won = (cur?.usedAt || 0) === r.usedAt) ? { room: r.room, usedAt: Date.now() } : undefined));
    if (won) {
      got = r;
      break;
    }
  }
  got ||= pick(all);
  if (got.usedAt && Date.now() - got.usedAt > ROOM_MS) await wipeRoom(got.room);
  return got.room;
}

/** Nach der Vergabe: einen freien Raum vorbereiten, damit der Nächste nicht wartet. */
export async function prepareDemoRoom(more = 1): Promise<void> {
  const all = await rooms();
  if (all.filter((r) => r.ready).length >= 3) return;
  const free = (r: Room) => !r.ready && Date.now() - r.usedAt > ROOM_MS && (!r.busy || Date.now() - r.busy > 120_000);
  const next = pick(all.filter(free));
  if (!next) return;
  let mine = false;
  await updateJson<Room>(roomPath(next.room), (cur) => ((mine = free(cur || next)) ? { room: next.room, usedAt: next.usedAt, busy: Date.now() } : undefined));
  if (!mine) return;
  if (next.usedAt) await wipeRoom(next.room);
  await Promise.all([ensureDemoData(next.room), ensureDemoFree(next.room)]);
  await putJson(roomPath(next.room), { room: next.room, usedAt: next.usedAt, ready: true });
  if (more > 1) await prepareDemoRoom(more - 1);
}

/** Alles löschen, was in diesem Raum entstanden ist. Fasst nur Daten an, die eindeutig zum Raum gehören. */
async function wipeRoom(room: string): Promise<void> {
  if (!DEMO_ROOMS.includes(room)) return;
  const a = demoAccounts(room);
  const companyId = (await getJson<{ companyId: string }>(a.pointer))?.companyId || "";
  const company = companyId ? await companyById(companyId) : null;
  // Nur die Beispiel-Firma genau dieses Raums, nie etwas anderes.
  const id = company?.demo && company.ownerEmail === a.admin ? companyId : "";
  const tag = encodeURIComponent(`.${room}@beispiel.de`);
  const paths = await listPaths("tmax/");
  const mine = new Set(paths.filter((p) => (p.includes("/demo-") && p.includes(tag)) || (id && p.includes(id)) || p === a.pointer));
  for (const t of await listJson<Task>("tmax/tasks/")) if (id && t.companyId === id) mine.add(`tmax/tasks/${t.id}.json`);
  for (const g of await listJson<{ id: string; demo?: boolean | string }>("tmax/market/gigs/")) if (g.demo === `demo-${room}`) { mine.add(`tmax/market/gigs/${g.id}.json`); for (const p of paths) if (p.startsWith(`tmax/market/deals/${g.id}-`)) mine.add(p); }
  await Promise.all([...mine].map((p) => deleteJson(p).catch(() => undefined)));
  forgetDemo();
  justWiped.add(room);
  justWipedFree.add(room);
}

/**
 * Demo-Mitarbeiter ohne Firma wieder an die Firma ihres Raums hängen (22.12.2026).
 * So kam es dazu: Die Ablage liefert kurz nach einem Schreiben noch den alten Stand. Speichert in diesem Moment
 * etwas anderes das Konto (Einstellungen der Einführung), schreibt es den alten Stand zurück, ohne Firma und
 * ohne Bild. Die Demo zeigte dann dauerhaft „Wie arbeitest du?" statt der Beispiel-Firma (iPhone, 22.12.2026).
 * Gilt nur für die drei Beispiel-Mitarbeiter eines Raums und nur für die Firma, auf die der Raum zeigt.
 */
export async function healDemoMember(me: StoredUser): Promise<StoredUser> {
  const acc = demoAccounts(demoRoomOf(me.email));
  const faces: Record<string, string> = { [acc.worker]: "p19", [acc.marco]: "p14", [acc.lena]: "p11" };
  const face = faces[me.email.toLowerCase()];
  if (!face) return me;
  const pointer = await getJson<{ companyId: string }>(acc.pointer);
  const firm = pointer?.companyId ? await companyById(pointer.companyId) : null;
  if (!firm?.demo || (me.companyId === firm.id && me.avatarUrl)) return me;
  const healed = { ...me, companyId: firm.id, memberRole: "worker" as const, avatarUrl: me.avatarUrl || `/kugel/${face}.webp` };
  await saveUser(healed);
  return healed;
}

/** Dasselbe für die ganze Mannschaft, wenn die Leitung ausprobiert: sonst steht sie allein in ihrer Firma (Android, 27.12.2026). */
export async function healDemoCrew(room: string): Promise<void> {
  const acc = demoAccounts(room);
  const firm = (await getJson<{ companyId: string }>(acc.pointer))?.companyId || "";
  if (!firm) return;
  await Promise.all(([[acc.worker, "Kerstin Beispiel", "p19"], [acc.marco, "Marco Beispiel", "p14"], [acc.lena, "Lena Beispiel", "p11"]] as const).map(async ([mail, name, face]) => {
    // Fehlt das Konto ganz, wird es neu angelegt, sonst nur wieder zugeordnet.
    await healDemoMember(await ensureUser(mail, name, "solo", face, firm));
  }));
}
