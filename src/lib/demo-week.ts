import { chatPath, convoKey } from "./chat";
import { demoAccounts } from "./demo-room";
import { berlinDateStr, berlinWallMs } from "./planist";
import { putJson } from "./store";
import type { Absence, ChatMessage, Company, ScheduleEntry, Shift, StoredUser } from "./types";

/**
 * Damit man beim Ausprobieren etwas sieht: zwei Wochen Dienstplan, ein
 * Urlaubsantrag und zwei Nachrichten. Feste Kennungen, darum nie doppelt.
 */
export const DEMO_SITE_KITA = { name: "Kita Sonnenhof", address: "Sonnenstraße 8, 84030 Ergolding", lat: 48.5731, lng: 12.1712 };

export async function seedDemoWeek(company: Company, room: string, lena: StoredUser): Promise<void> {
  const a = demoAccounts(room);
  const praxis = "Praxis Dr. Sommer", buero = "Büro am Stadtpark", kita = DEMO_SITE_KITA.name;
  const now = Date.now(), today = berlinDateStr(new Date(now));
  const writes: Promise<unknown>[] = [];
  const put = (email: string, date: string, startTime: string, endTime: string, title: string, label: string, note?: string) => {
    const id = `demo-plan-${date}-${startTime.replace(":", "")}`;
    const e: ScheduleEntry = { id, userEmail: email, companyId: company.id, date, startTime, endTime, title, label, ...(note ? { note } : {}), assignedBy: a.admin, createdAt: new Date(now).toISOString() } as ScheduleEntry;
    writes.push(putJson(`tmax/schedule/${encodeURIComponent(email)}/${id}.json`, e));
  };
  for (let n = 0; n < 14; n++) {
    const d = new Date(now + n * 86_400_000), date = berlinDateStr(d);
    const wd = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (wd === 0 || (wd === 6 && n > 0)) continue;
    if (n > 0) {
      put(a.worker, date, "06:00", "09:30", "Unterhaltsreinigung", praxis, "Schlüssel liegt beim Empfang");
      if (wd % 2) put(a.worker, date, "14:00", "16:00", "Treppenhaus", kita);
      put(a.marco, date, "17:00", "20:00", "Büroreinigung", buero);
      put(a.lena, date, "15:30", "19:00", wd === 5 ? "Grundreinigung" : "Unterhaltsreinigung", kita);
      if (wd === 2 || wd === 4) put(a.admin, date, "10:00", "11:00", "Kontrolle", wd === 2 ? praxis : kita);
      if (wd === 3) put(a.lena, date, "08:00", "11:00", "Glasreinigung", buero);
    }
  }
  // Was schon gearbeitet wurde, damit Stundenzettel und Löhne nicht leer sind.
  const done = (email: string, date: string, start: string, end: string, label: string, pause = 0) => {
    const from = berlinWallMs(date, start), to = berlinWallMs(date, end), iso = (ms: number) => new Date(ms).toISOString();
    const at = { lat: 48.5442, lng: 12.1467 };
    const s: Shift = { id: `demo-war-${date}-${start.replace(":", "")}`, userEmail: email, status: "done", startAt: iso(from), endAt: iso(to), startGeo: { ...at, at: iso(from) }, endGeo: { ...at, at: iso(to) }, breaks: pause ? [{ id: `demo-p-${date}`, startAt: iso(from + 2 * 3600_000), endAt: iso(from + 2 * 3600_000 + pause * 60_000) }] : [], label, createdAt: iso(from) } as Shift;
    writes.push(putJson(`tmax/shifts/${encodeURIComponent(email)}/${s.id}.json`, s));
  };
  for (let n = 1; n <= 18; n++) {
    const date = berlinDateStr(new Date(now - n * 86_400_000)), wd = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    done(a.worker, date, "06:00", wd === 5 ? "10:15" : "09:30", praxis, wd === 5 ? 15 : 0);
    if (wd % 2) done(a.worker, date, "14:00", "16:10", kita);
    done(a.marco, date, "17:00", "20:05", buero);
    done(a.lena, date, "15:30", "19:00", kita, 15);
  }
  // Heute kommt für Kerstin noch etwas, solange der Tag lang genug ist.
  const next = Math.ceil((now + 50 * 60_000) / 1_800_000) * 1_800_000;
  const hm = (ms: number) => new Date(ms).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
  if (berlinDateStr(new Date(next + 2 * 3600_000)) === today) put(a.worker, today, hm(next), hm(next + 2 * 3600_000), "Büroreinigung", buero, "Konferenzraum zuerst, dort ist um 18 Uhr ein Termin");
  if (berlinDateStr(new Date(next + 2 * 3600_000)) === today) put(a.admin, today, hm(next), hm(next + 3600_000), "Kontrolle", praxis, "Zusammen mit Frau Dr. Sommer");
  if (now < berlinWallMs(today, "15:00")) put(a.lena, today, "15:30", "19:00", "Unterhaltsreinigung", kita);

  const day = (n: number) => berlinDateStr(new Date(now + n * 86_400_000));
  const off: Absence = { id: "demo-urlaub", companyId: company.id, userEmail: a.lena, userName: lena.name, kind: "urlaub", from: day(17), to: day(21), note: "Familie besuchen", status: "beantragt", createdAt: new Date(now - 3 * 3600_000).toISOString() };
  writes.push(putJson(`tmax/absences/${company.id}/${off.id}.json`, off));
  const say = (n: number, from: string, name: string, to: string, body: string, min: number) => {
    const key = convoKey(from, to);
    const m: ChatMessage = { id: `demo-nachricht-${n}`, companyId: company.id, convoKey: key, fromEmail: from, fromName: name, toEmail: to, body, createdAt: new Date(now - min * 60_000).toISOString() };
    writes.push(putJson(chatPath(company.id, key, m.id), m));
  };
  say(1, a.marco, "Marco Beispiel", a.admin, "Bin im Büro am Stadtpark. Die Seife in der Küche geht zur Neige.", 24);
  say(2, a.worker, "Kerstin Beispiel", a.admin, "Praxis ist fertig, Fotos sind drin.", 58);
  say(3, a.admin, room ? "Petra Beispiel" : "Demo Inhaber", a.worker, "Super, danke dir. Schaffst du heute noch das Büro?", 50);
  await Promise.all(writes);
}
