/**
 * Objekte und Termine als Karte mit Bild (M135, 31.12.2026: „mehr Visuals in die Ausgabe"). Feste Regeln, kein Sprachmodell.
 * Nur für Apps, die diese Karte kennen: sie schicken `cards: 2` mit. Alle anderen bekommen dieselbe Antwort als Text.
 */
import { loadPeople } from "@/lib/assignment";
import type { clientFacts } from "@/lib/ai/client-ask";
import { LANG_LOCALE, type Lang } from "@/lib/i18n/core";
import type { McpContext } from "@/lib/mcp/tools";

export type SiteCard = { kind: "sites"; items: { site: string; text: string; value: string }[]; more: number };
export type SiteFact = { reply: string; intro?: string; show?: SiteCard };

const ASK_SITES = /^(?:welche|zeig(?: mir)?(?: alle)?|liste)\b.*\bobjekte\b|^(?:unsere|meine|alle) objekte[ ?.!]*$|^(?:which|what|show me|list)\b.*\bsites\b|^(?:jakie|pokaż)\b.*\bobiekty|^(?:какие|покажи)\s.*объект/iu;
const VISIT = /termin|wann|kommt|visit|when|kiedy|когда|визит/i;
const SAY: Record<Lang, { today: string; free: string; sites: (n: number) => string; none: string; visits: string; later: string }> = {
  de: { today: "Heute", free: "Heute nichts geplant", sites: (n) => (n === 1 ? "Ein Objekt:" : `${n} Objekte:`), none: "Es ist noch kein Objekt angelegt.", visits: "Die nächsten Termine:", later: "Kein Termin geplant" },
  en: { today: "Today", free: "Nothing planned today", sites: (n) => (n === 1 ? "One site:" : `${n} sites:`), none: "There is no site yet.", visits: "The next visits:", later: "No visit planned" },
  pl: { today: "Dzisiaj", free: "Dziś nic nie zaplanowano", sites: (n) => `Obiekty: ${n}`, none: "Nie ma jeszcze żadnego obiektu.", visits: "Najbliższe terminy:", later: "Brak zaplanowanych terminów" },
  ru: { today: "Сегодня", free: "На сегодня ничего не запланировано", sites: (n) => `Объекты: ${n}`, none: "Объектов пока нет.", visits: "Ближайшие визиты:", later: "Визитов не запланировано" },
};
const berlinDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(new Date());
const span = (a?: string, b?: string) => [a, b].filter(Boolean).join("–");
const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
const MOST = 8;

function answer(intro: string, all: SiteCard["items"], cards: boolean): SiteFact {
  const items = all.slice(0, MOST), more = Math.max(0, all.length - MOST);
  const reply = [intro, ...items.map((i) => `• ${[i.site, i.text, i.value].filter(Boolean).join(", ")}`), ...(more ? [`+ ${more}`] : [])].join("\n");
  return cards ? { reply, intro, show: { kind: "sites", items, more } } : { reply };
}

/** „Welche Objekte haben wir?": jedes Objekt mit dem, was heute dort ist. Die Leitung sieht alle Einsätze, eine Kraft nur die eigenen. */
export async function sitesAnswer(ctx: McpContext, text: string, lang: Lang, cards: boolean): Promise<SiteFact | null> {
  if (text.length > 70 || !ASK_SITES.test(text.trim())) return null;
  const say = SAY[lang], sites = ctx.company.sites || [];
  if (!sites.length) return { reply: say.none };
  const today = berlinDay(), mine = ctx.user.email.toLowerCase();
  const plan = (await loadPeople(ctx.company)).filter((p) => ctx.isAdmin || p.user.email.toLowerCase() === mine)
    .flatMap((p) => p.entries.filter((e) => e.date === today).map((e) => ({ who: p.user.name.split(" ")[0], place: e.label || e.title || "", from: e.startTime || "", to: e.endTime || "" })));
  const rows = sites.map((s) => {
    const here = plan.filter((e) => same(e.place, s.name)).sort((a, b) => a.from.localeCompare(b.from));
    const names = [...new Set(here.map((e) => e.who))];
    return { site: s.name, text: here.length ? (ctx.isAdmin ? names.join(", ") : say.today) : say.free, value: here.length ? span(here[0].from, here.map((e) => e.to).sort().pop()) : "" };
  });
  // Wo heute gearbeitet wird, steht oben.
  return answer(say.sites(sites.length), [...rows.filter((r) => r.value), ...rows.filter((r) => !r.value)], cards);
}

/** Dasselbe für Auftraggeber, nur aus ihren eigenen Angaben: Termine ohne Namen, Objekte mit dem nächsten Termin. */
export function clientCard(question: string, f: Awaited<ReturnType<typeof clientFacts>>, lang: Lang): SiteFact | null {
  const say = SAY[lang], today = berlinDay();
  const day = (d: string) => (d === today ? say.today : new Date(`${d}T12:00:00Z`).toLocaleDateString(LANG_LOCALE[lang], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }));
  if (ASK_SITES.test(question.trim()) && f.sites.length) {
    return answer(say.sites(f.sites.length), f.sites.map((site) => { const v = f.visits.find((x) => same(x.site, site)); return { site, text: v ? day(v.date) : say.later, value: v ? span(v.startTime, v.endTime) : "" }; }), true);
  }
  return VISIT.test(question) && f.visits.length ? answer(say.visits, f.visits.map((v) => ({ site: v.site, text: day(v.date), value: span(v.startTime, v.endTime) })), true) : null;
}
