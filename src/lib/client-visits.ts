import { companyMembers } from "./company";
import { entriesAt } from "./workdata";
import type { Company } from "./types";

/**
 * Auftraggeber: die kommenden Termine an den eigenen Objekten (Widget, M7, und Nello, M23). Nur Objekt, Tag und Uhrzeit,
 * nie wer kommt, und nichts an fremden Objekten. `names` sind die eigenen Objekte (lib/client-gate, ownSites).
 */
export async function nextVisits(company: Company, names: string[]) {
  const own = new Map(names.map((n) => [n.trim().toLowerCase(), n]));
  if (!own.size) return [];
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
  const team = (await companyMembers(company.id)).filter((m) => m.memberRole !== "client").map((m) => m.email);
  const plans = await Promise.all([...new Set([company.ownerEmail, ...team].map((e) => e.toLowerCase()))].map((e) => entriesAt(company.id, e).catch(() => [])));
  const seen = new Map<string, { site: string; date: string; startTime: string; endTime: string }>();
  for (const e of plans.flat()) {
    const site = own.get((e.label || e.title || "").trim().toLowerCase());
    if (!site || e.date < today) continue;
    seen.set(`${e.date}|${e.startTime}|${e.endTime}|${site}`, { site, date: e.date, startTime: e.startTime || "", endTime: e.endTime || "" });
  }
  return [...seen.values()].sort((a, b) => `${a.date}T${a.startTime}`.localeCompare(`${b.date}T${b.startTime}`)).slice(0, 6);
}
