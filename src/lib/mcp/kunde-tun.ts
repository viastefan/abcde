/**
 * Was ein Auftraggeber über Nello oder seine eigene KI auslösen kann (01.01.2027): Termin absagen oder verlegen lassen, der Leitung
 * schreiben, etwas beanstanden, bewerten. Alles geht denselben Weg wie in der App: als Nachricht an die Leitung oder als Bewertung.
 * Den Plan ändert nie ein Kunde, das entscheidet die Leitung. Andere Kunden und das Team bleiben unsichtbar.
 */
import { ownSites } from "@/lib/client-gate";
import { nextVisits } from "@/lib/client-visits";
import { dayDe } from "@/lib/shift-request";
import type { Company, StoredUser } from "@/lib/types";
import { weather } from "@/lib/wetter";
import { healthTalk } from "@/lib/ai/health";
import { app } from "./mehr";

export type ClientAccess = { me: StoredUser; company: Company };
type Out = { ok: boolean; data: unknown; summary: string };
type Args = Record<string, unknown>;
export type ClientDo = { name: string; description: string; inputSchema: Record<string, unknown>; readOnly?: boolean; run: (c: ClientAccess, a: Args) => Promise<Out>; /** Steht auf der Karte, bevor die Person Ja sagt. */ card?: (c: ClientAccess, a: Args) => Promise<{ args: Args; text: string } | { error: string }> };

const str = (v: unknown, max = 1200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const no = (error: string, more: Record<string, unknown> = {}): Out => ({ ok: false, data: { error, ...more }, summary: error });
const t = (description: string, more: Args = {}) => ({ type: "string", description, ...more });
const chat = () => import("@/app/api/chat/route") as Promise<Record<string, unknown>>;
const ratings = () => import("@/app/api/ratings/route") as Promise<Record<string, unknown>>;

async function write(c: ClientAccess, body: string, summary: string): Promise<Out> {
  // Über Krankheit schreibt man selbst: eine KI trägt das nirgends ein.
  if (healthTalk(body, (c.company.sites || []).map((s) => s.name))) return no("Das schreibst du der Leitung am besten selbst im Chat.");
  const r = await app({ user: c.me, company: c.company }, chat, "POST", { toEmail: c.company.ownerEmail, body });
  return r.ok ? { ok: true, data: { gesendet: body, hinweis: "Die Leitung hat Bescheid und antwortet im Chat." }, summary } : no(str(r.d.error) || "Das hat nicht geklappt.");
}
const say = (v: { site: string; date: string; startTime: string; endTime: string }) => `${v.site}, ${dayDe(v.date)}, ${[v.startTime, v.endTime].filter(Boolean).join("–")} Uhr`;
async function visit(c: ClientAccess, a: Args) {
  const names = ownSites(c.me, c.company.sites).map((s) => s.name);
  const all = (await nextVisits(c.company, names)).filter((v) => (!str(a.objekt) || v.site.toLowerCase().includes(str(a.objekt).toLowerCase())) && (!str(a.tag) || v.date === a.tag) && (!str(a.von) || v.startTime === a.von));
  return all[0];
}
const VISIT = { objekt: t("Objekt (leer: das vom nächsten Termin)"), tag: t("Tag des Termins YYYY-MM-DD (leer: der nächste)"), von: t("Beginn HH:MM (optional)") };

export const CLIENT_DO: ClientDo[] = [
  {
    name: "stundello_visit_request", description: "Einen Termin an meinem Objekt absagen oder verlegen lassen, zum Beispiel „sag den nächsten Termin ab“. Die Leitung bekommt den Wunsch sofort und bestätigt ihn; bis dahin gilt der Termin.",
    inputSchema: { type: "object", required: ["art"], properties: { art: t("absagen oder verlegen", { enum: ["absagen", "verlegen"] }), ...VISIT, neuerTag: t("Wunschtag YYYY-MM-DD"), neueZeit: t("Wunschzeit HH:MM"), grund: t("Kurzer Grund (optional)") } },
    async card(c, a) {
      const v = await visit(c, a);
      if (!v) return { error: "So einen Termin finde ich nicht." };
      const wish = a.art === "verlegen" ? [/^\d{4}-\d{2}-\d{2}$/.test(str(a.neuerTag)) ? dayDe(str(a.neuerTag)) : "", str(a.neueZeit) ? `${str(a.neueZeit, 5)} Uhr` : ""].filter(Boolean).join(", ") : "";
      if (a.art === "verlegen" && !wish) return { error: "Auf wann soll der Termin gelegt werden?" };
      return { args: { ...a, objekt: v.site, tag: v.date, von: v.startTime }, text: a.art === "verlegen" ? `Termin verlegen: ${say(v)}, lieber ${wish}` : `Termin absagen: ${say(v)}` };
    },
    async run(c, a) {
      const k = await this.card!(c, a);
      if ("error" in k) return no(k.error, { termine: await nextVisits(c.company, ownSites(c.me, c.company.sites).map((s) => s.name)) });
      return write(c, `${k.text}.${str(a.grund, 300) ? ` ${str(a.grund, 300)}` : ""}`, `${k.text}, angefragt`);
    },
  },
  {
    name: "stundello_message", description: "Der Leitung der Reinigungsfirma eine Nachricht schreiben: Frage, Wunsch oder Mangel.",
    inputSchema: { type: "object", required: ["text"], properties: { text: t("Die Nachricht, im Namen der Person") } },
    card: async (_c, a) => (str(a.text) ? { args: a, text: `Nachricht an die Leitung: ${str(a.text, 140)}` } : { error: "Was soll in der Nachricht stehen?" }),
    run: async (c, a) => (str(a.text) ? write(c, str(a.text, 2000), "Nachricht an die Leitung gesendet") : no("Nachricht ist leer.")),
  },
  {
    name: "stundello_rate", description: "Die Reinigung an meinem Objekt bewerten, ein bis fünf Sterne, einmal am Tag.",
    inputSchema: { type: "object", required: ["sterne"], properties: { objekt: t("Objekt (leer, wenn es nur eines gibt)"), sterne: { type: "integer", minimum: 1, maximum: 5, description: "Sterne" }, text: t("Ein Satz dazu (optional)") } },
    async card(c, a) {
      const own = ownSites(c.me, c.company.sites).map((s) => s.name), s = own.find((x) => str(a.objekt) && x.toLowerCase().includes(str(a.objekt).toLowerCase())) || (own.length === 1 ? own[0] : undefined);
      return s ? { args: { ...a, objekt: s }, text: `${Number(a.sterne)} von 5 Sternen für ${s}` } : { error: `Welches Objekt: ${own.join(", ")}?` };
    },
    async run(c, a) {
      const k = await this.card!(c, a);
      if ("error" in k) return no(k.error);
      const r = await app({ user: c.me, company: c.company }, ratings, "POST", { site: k.args.objekt, stars: Number(a.sterne), tags: [], text: str(a.text, 400) });
      return r.ok ? { ok: true, data: { bewertet: k.text }, summary: k.text } : no(str(r.d.error) || "Das hat nicht geklappt.");
    },
  },
  {
    name: "stundello_weather", readOnly: true, description: "Das Wetter an meinem Objekt oder an irgendeinem Ort, jetzt und die nächsten sieben Tage.",
    inputSchema: { type: "object", properties: { ort: t("Stadt oder Adresse (leer: mein Objekt)") } },
    async run(c, a) {
      const own = ownSites(c.me, c.company.sites), s = own.find((x) => !str(a.ort) || x.name.toLowerCase().includes(str(a.ort).toLowerCase()));
      const w = await weather(s?.lat && s.lng ? { place: s.name, lat: s.lat, lng: s.lng } : { place: str(a.ort, 120) });
      return "error" in w ? no(w.error) : { ok: true, data: w, summary: `Wetter für ${w.ort} gelesen` };
    },
  },
];
export const clientDo = (name: string) => CLIENT_DO.find((x) => x.name === name);
