import { loadOnSite, onSiteNameKey, saveOnSite } from "./onsite";
import { listSites } from "./sites";
import { notifyUser } from "./notify";
import { berlinDateStr } from "./planist";
import { companyTasks } from "./plans";
import { dueOf, isService, type Due } from "./service-due";
import { leadsOf } from "./shift-request";
import { getJson, putJson } from "./store";
import { taskProgress, type Company } from "./types";
import type { ServiceId } from "./onsite-data";

export type SiteDue = Due & { siteId: string; siteName: string };

/** Objekte der Firma und die, die nur im Verzeichnis stehen (am Handy angelegt). */
async function allSites(company: Company): Promise<{ id: string; name: string }[]> {
  const own = (company.sites || []).map(({ id, name }) => ({ id, name }));
  const known = new Set(own.map((s) => s.name.trim().toLowerCase()));
  const more = (await listSites(company.id).catch(() => [])).filter((s) => !known.has(s.name.trim().toLowerCase()));
  return [...own, ...more.map((s) => ({ id: onSiteNameKey(s.name), name: s.name }))];
}

/** Alles Wiederkehrende der Firma. Erledigte Aufgaben („Fenster putzen") zählen von selbst mit. */
export async function companyDue(company: Company): Promise<SiteDue[]> {
  const today = berlinDateStr(new Date());
  const tasks = (await companyTasks(company.id)).filter((t) => t.siteName && taskProgress(t).complete);
  const out: SiteDue[] = [];
  for (const site of await allSites(company)) {
    const { services } = await loadOnSite(company, site);
    const here = tasks.filter((t) => t.siteName?.trim().toLowerCase() === site.name.trim().toLowerCase());
    for (const s of services) {
      const seen = here.filter((t) => isService(s.id, `${t.title} ${t.areas.map((a) => a.label).join(" ")}`)).map((t) => (t.completedAt ? berlinDateStr(new Date(t.completedAt)) : t.date)).sort().pop();
      const due = dueOf(s, today, seen);
      if (due) out.push({ ...due, siteId: site.id, siteName: site.name });
    }
  }
  return out.sort((a, b) => (a.next || "9").localeCompare(b.next || "9"));
}

export async function setService(company: Company, siteId: string, service: ServiceId, patch: { lastDone?: string; snooze?: string }, by: string): Promise<boolean> {
  const site = (await allSites(company)).find((s) => s.id === siteId);
  if (!site) return false;
  const cur = await loadOnSite(company, site);
  if (!cur.services.some((s) => s.id === service)) return false;
  await saveOnSite(company.id, site.id, { services: cur.services.map((s) => (s.id === service ? { ...s, ...patch } : s)) }, by, cur);
  return true;
}

/** Einmal je Fälligkeit an die Leitung, nie nachts. */
export async function notifyDue(company: Company): Promise<number> {
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hour12: false }).format(new Date()));
  if (hour < 8 || hour > 18) return 0;
  let sent = 0;
  for (const d of await companyDue(company)) {
    if (d.snoozed || (d.state !== "bald" && d.state !== "ueberfaellig")) continue;
    const mark = `tmax/meta/service-due/${company.id}/${d.siteId}-${d.service}-${d.next}-${d.state}.json`;
    if (await getJson(mark).catch(() => null)) continue;
    await putJson(mark, { at: new Date().toISOString() });
    const de = (x: string) => x.split("-").reverse().join(".");
    for (const email of await leadsOf(company)) {
      await notifyUser({ userEmail: email, companyId: company.id, kind: "service.due", title: `${d.siteName}: ${d.name} ${d.state === "ueberfaellig" ? "ist überfällig" : "steht an"}`, body: `Zuletzt am ${de(d.last!)}, ${d.rhythm}. Dran ${d.state === "ueberfaellig" ? "war" : "ist"} sie am ${de(d.next!)}.`, ref: { type: "service", id: d.siteId, email } }).catch(() => undefined);
      sent += 1;
    }
  }
  return sent;
}
