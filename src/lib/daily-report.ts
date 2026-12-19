/**
 * Gesprochener Tagesbericht (Feature-Paket 16:30 Uhr, Teil d):
 * Ein kurzer, vorlesbarer Text aus den ECHTEN Daten des Tages —
 * für Mitarbeiter (eigene Schichten, Zeiten, Coins) und für Admins
 * (Team-Stand: wer läuft, was steht heute an). Der Text entsteht
 * serverseitig aus denselben Datensätzen wie die Ansichten; die
 * Wiedergabe läuft auf dem Gerät (SpeechSynthesis, de-DE) — jederzeit
 * abspielbar über den Lautsprecher-Knopf auf der Startansicht.
 * Keine erfundenen Zahlen: Was nicht da ist, wird nicht erwähnt.
 */
import { entriesAt, shiftsAt } from "./workdata";
import { companyMembers, companyOfUser } from "./company";
import { balanceOf, listLedger } from "./game";
import { listEntries } from "./planning";
import { listJson } from "./store";
import type { Shift, StoredUser } from "./types";

function berlinToday(): string {
  const parts = new Intl.DateTimeFormat("de-DE", {
    timeZone: "Europe/Berlin",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (t: string) => parts.find((p) => p.type === t)?.value || "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dayPart(): string {
  const h = Number(
    new Intl.DateTimeFormat("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", hour12: false }).format(new Date()),
  );
  if (h < 11) return "Guten Morgen";
  if (h < 17) return "Guten Tag";
  return "Guten Abend";
}

function minutesText(ms: number): string {
  const min = Math.round(ms / 60000);
  if (min < 60) return `${min} Minuten`;
  const h = Math.floor(min / 60);
  const rest = min % 60;
  return rest ? `${h} Stunden und ${rest} Minuten` : `${h} Stunden`;
}

const firstName = (name: string) => (name || "").split(/\s+/)[0] || "";

export async function buildDailyReport(user: StoredUser): Promise<{ text: string; date: string }> {
  const today = berlinToday();
  const lines: string[] = [`${dayPart()}, ${firstName(user.name)}. Dein Tagesbericht.`];
  const company = await companyOfUser(user).catch(() => null);
  const isLead = user.role === "lead";

  const ownEntries = (await listEntries(user.email).catch(() => [])).filter((e) => e.date === today);
  const ownShifts = (await listJson<Shift>(`tmax/shifts/${encodeURIComponent(user.email.toLowerCase())}/`).catch(
    () => [] as Shift[],
  )).filter((s) => s.startAt.slice(0, 10) === today);
  const running = ownShifts.find((s) => s.status === "running" || s.status === "paused");
  const workedMs = ownShifts.reduce((sum, s) => {
    const end = s.endAt ? new Date(s.endAt).getTime() : Date.now();
    return sum + Math.max(0, end - new Date(s.startAt).getTime());
  }, 0);

  if (running) {
    lines.push(`Deine Schicht läuft seit ${running.startAt.slice(11, 16)} Uhr${running.label ? ` bei ${running.label}` : ""}.`);
  }
  if (ownEntries.length) {
    const list = ownEntries
      .slice()
      .sort((a, b) => a.startTime.localeCompare(b.startTime))
      .map((e) => `${e.title} um ${e.startTime} Uhr`)
      .join(", ");
    lines.push(`Heute ${ownEntries.length === 1 ? "steht ein Einsatz" : `stehen ${ownEntries.length} Einsätze`} an: ${list}.`);
  } else if (!running) {
    lines.push("Für heute ist kein Einsatz eingetragen.");
  }
  if (workedMs > 0) lines.push(`Gearbeitet hast du heute ${minutesText(workedMs)}.`);
  if (company) {
    const coins = balanceOf(await listLedger(company.id, user.email).catch(() => []));
    if (coins > 0) lines.push(`Dein Coin-Stand: ${coins}.`);
  }

  if (isLead && company) {
    const members = await companyMembers(company.id).catch(() => []);
    let activeNow = 0;
    let teamEntries = 0;
    for (const m of members) {
      const shifts = await shiftsAt(company.id, m.email).catch(
        () => [] as Shift[],
      );
      if (shifts.some((s) => s.status === "running")) activeNow += 1;
      const entries = await entriesAt(company.id, m.email).catch(() => []);
      teamEntries += entries.filter((e) => e.date === today).length;
    }
    if (members.length > 0) {
      lines.push(
        `Zum Team: ${members.length} ${members.length === 1 ? "Person" : "Personen"}, ${activeNow} gerade im Einsatz, ${teamEntries} Einsätze heute im Plan.`,
      );
    }
  }

  lines.push("Das war dein Überblick. Einen guten Tag dir.");
  return { text: lines.join(" "), date: today };
}
