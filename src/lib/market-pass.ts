import { createHash } from "crypto";
import { MarketError, txt, type Booking, type Gig } from "./market";
import { DEAL_POINTS, gigPay, PASS_COUNTRIES, PASS_FORMS, PASS_POINTS, PASS_VERSION, type PassCountry, type PassForm, type PassView } from "./market-data";
import { PASS_DAYS } from "./market-rules";
import { listPdf } from "./pdf";
import { berlinDateStr } from "./planist";
import { open, seal } from "./secretbox";
import { getJson, listJson, putJson } from "./store";
import type { StoredUser } from "./types";

/**
 * Freischaltung für den Marktplatz (Stefan, 16.12.2026): Anschauen darf jeder,
 * annehmen nur, wer sein Gewerbe, seine Steuerdaten und die rechtlichen Punkte
 * angegeben hat. Alles liegt verschlüsselt, jede Erklärung mit Fassung, Wortlaut
 * und Zeitpunkt. Reinigung ist ein Gewerbe, kein freier Beruf.
 * Die Texte sind noch nicht anwaltlich geprüft (PASS_VERSION hochzählen, wenn sie sich ändern:
 * dann bestätigt jeder neu).
 */
export type Pass = {
  v: number; name: string; firm?: string; form: PassForm; country: PassCountry; birth: string; street: string; zip: string; city: string;
  taxNumber: string; taxId?: string; vatId?: string; insurer: string; doc?: { name: string; type: string; sha: string };
  agreed: { key: string; text: string }[]; at: string;
};
type Stored = { v: number; at: string; sealed: string };
export type Deal = {
  id: string; gigId: string; at: string; v: number;
  client: { firm: string; by: string }; worker: { name: string; firm?: string; street: string; zip: string; city: string; email: string };
  work: { kind: string; title: string; date: string; start: string; end: string; place: string; note?: string; material: boolean; people: string[]; pay: Gig["pay"]; sum: number };
  /** Für die Meldung nach dem PStTG (lib/market-tax.ts). Steht nie im PDF und bleibt, auch wenn das Konto gelöscht wird. */
  tax?: { form: PassForm; country: PassCountry; birth: string; taxNumber: string; taxId?: string; vatId?: string };
  points: { who: "betrieb" | "person"; text: string; at: string }[]; sha: string;
};

const enc = (s: string) => encodeURIComponent(s.trim().toLowerCase());
const passPath = (email: string) => `tmax/market/pass/${enc(email)}.json`;
const docPath = (email: string) => `tmax/market/passdoc/${enc(email)}.json`;
const dealPath = (gigId: string, email: string) => `tmax/market/deals/${gigId}-${createHash("sha256").update(email.trim().toLowerCase()).digest("hex").slice(0, 16)}.json`;
export const passPaths = (email: string) => [passPath(email), docPath(email)];

export async function getPass(email: string): Promise<Pass | null> {
  return open<Pass>("marktplatz", (await getJson<Stored>(passPath(email)))?.sealed);
}
/** Gilt ein Jahr und nur für die aktuelle Fassung der Erklärungen. */
export const passOk = (p: Pass | null): p is Pass => Boolean(p && p.v === PASS_VERSION && Date.now() - Date.parse(p.at) < PASS_DAYS * 86_400_000);

/** Was die Person selbst sieht: Nummern nur mit den letzten Stellen. */
export function passView(p: Pass | null): PassView {
  if (!p) return { ok: false };
  const end = (s?: string) => (s ? `•••• ${s.slice(-3)}` : undefined);
  return { ok: passOk(p), at: p.at, name: p.name, firm: p.firm, form: p.form, country: p.country, birth: p.birth, street: p.street, zip: p.zip, city: p.city, insurer: p.insurer, taxEnd: end(p.taxNumber), idEnd: end(p.taxId), vatId: p.vatId, doc: p.doc?.name };
}

/** Steuer-ID mit Prüfziffer (ISO 7064, Mod 11,10). */
export function taxIdOk(id: string): boolean {
  if (!/^[1-9]\d{10}$/.test(id)) return false;
  let p = 10;
  for (let i = 0; i < 10; i++) { let s = (Number(id[i]) + p) % 10; if (s === 0) s = 10; p = (s * 2) % 11; }
  return (11 - p) % 10 === Number(id[10]);
}
const age = (birth: string) => { const t = berlinDateStr(new Date()); return Number(t.slice(0, 4)) - Number(birth.slice(0, 4)) - (t.slice(5) < birth.slice(5) ? 1 : 0); };

export async function savePass(u: StoredUser, raw: Record<string, unknown>, demo: boolean): Promise<Pass> {
  const old = await getPass(u.email);
  const need = (key: string, n: number, what: string) => { const v = txt(raw[key], n); if (v.length < 2) throw new MarketError(`${what} fehlt noch.`); return v; };
  const country = PASS_COUNTRIES.includes(raw.country as PassCountry) ? (raw.country as PassCountry) : "DE";
  const form = PASS_FORMS.includes(raw.form as PassForm) ? (raw.form as PassForm) : "einzel";
  const name = need("name", 80, "Dein Name");
  if (!/\S+\s+\S+/.test(name)) throw new MarketError("Bitte Vor- und Nachnamen angeben, wie im Ausweis.");
  const firm = txt(raw.firm, 100);
  if ((form === "gmbh" || form === "gbr") && !firm) throw new MarketError("Der Name deiner Firma fehlt noch.");
  const birth = txt(raw.birth, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth) || Number.isNaN(Date.parse(birth)) || age(birth) > 100) throw new MarketError("Dein Geburtsdatum fehlt noch.");
  if (age(birth) < 18) throw new MarketError("Aufträge annehmen geht ab 18 Jahren.", 403);
  const street = need("street", 120, "Straße und Hausnummer"), zip = need("zip", 10, "Die Postleitzahl"), city = need("city", 60, "Der Ort");
  // Leer gelassen = die gespeicherte Nummer bleibt.
  const taxNumber = txt(raw.taxNumber, 30).replace(/\s/g, "") || old?.taxNumber || "";
  const digits = taxNumber.replace(/\D/g, "").length;
  if (country === "CH" ? !/^CHE/i.test(taxNumber) || digits !== 9 : country === "AT" ? digits !== 9 : digits < 10 || digits > 13) throw new MarketError(country === "CH" ? "Bitte deine UID angeben, zum Beispiel CHE-123.456.789." : "Bitte deine Steuernummer prüfen. Sie steht auf dem Bescheid vom Finanzamt.");
  const taxId = txt(raw.taxId, 20).replace(/\s/g, "") || old?.taxId || "";
  if (country === "DE" && form !== "gmbh" && !taxIdOk(taxId)) throw new MarketError("Bitte deine Steuer-ID prüfen. Sie hat 11 Ziffern.");
  const vatId = txt(raw.vatId, 20).replace(/[\s.-]/g, "").toUpperCase();
  if (vatId && !/^(DE\d{9}|ATU\d{8}|CHE\d{9}(MWST|TVA|IVA)?)$/.test(vatId)) throw new MarketError("Bitte deine USt-ID prüfen oder leer lassen.");
  const insurer = need("insurer", 80, "Deine Betriebshaftpflicht");
  const ticked = Array.isArray(raw.agreed) ? (raw.agreed as unknown[]) : [];
  if (!PASS_POINTS.every((p) => ticked.includes(p.key))) throw new MarketError("Bitte bestätige alle Punkte.");

  let doc = old?.doc;
  const file = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(typeof raw.docUrl === "string" ? raw.docUrl : "");
  if (file) {
    if (file[2].length > 4_200_000) throw new MarketError("Die Datei ist zu groß, höchstens 3 MB.");
    doc = { name: txt(raw.docName, 80) || "Gewerbeanmeldung", type: file[1], sha: createHash("sha256").update(file[2]).digest("hex") };
    await putJson(docPath(u.email), { v: 1, at: new Date().toISOString(), sealed: seal("marktplatz", { ...doc, data: file[2] }) });
  }
  if (!doc && !demo) throw new MarketError("Ein Foto deiner Gewerbeanmeldung fehlt noch.");

  const pass: Pass = {
    v: PASS_VERSION, name, ...(firm ? { firm } : {}), form, country, birth, street, zip, city, taxNumber, ...(taxId ? { taxId } : {}), ...(vatId ? { vatId } : {}), insurer, ...(doc ? { doc } : {}),
    agreed: PASS_POINTS.map((p) => ({ key: p.key, text: p.text })), at: new Date().toISOString(),
  };
  await putJson(passPath(u.email), { v: 1, at: pass.at, sealed: seal("marktplatz", pass) });
  return pass;
}

/** Beleg zur Zusage: wer, was, wann, wofür und was beide bestätigt haben. Wird einmal geschrieben und nie geändert. */
export async function recordDeal(gig: Gig, b: Booking, kindName: string): Promise<Deal | null> {
  const path = dealPath(gig.id, b.email);
  const was = open<Deal>("marktplatz", (await getJson<Stored>(path))?.sealed);
  if (was && was.points.some((p) => p.at === b.agreed?.at)) return was;
  const pass = await getPass(b.email);
  if (!pass) return null;
  const at = new Date().toISOString();
  const people = (b.team?.people || [b]).map((p) => p.name);
  const body: Omit<Deal, "sha"> = {
    id: `${gig.date.replace(/-/g, "")}-${gig.id.slice(0, 6).toUpperCase()}`, gigId: gig.id, at, v: PASS_VERSION,
    client: { firm: gig.companyName, by: gig.postedBy }, worker: { name: pass.name, ...(pass.firm ? { firm: pass.firm } : {}), street: pass.street, zip: pass.zip, city: pass.city, email: b.email },
    work: { kind: kindName, title: gig.title || kindName, date: gig.date, start: gig.start, end: gig.end, place: [gig.site, gig.address || `${gig.zip} ${gig.city}`].filter(Boolean).join(", "), ...(gig.note ? { note: gig.note } : {}), material: gig.material, people, pay: gig.pay, sum: Math.round(gigPay(gig) * people.length * 100) / 100 },
    tax: { form: pass.form, country: pass.country, birth: pass.birth, taxNumber: pass.taxNumber, ...(pass.taxId ? { taxId: pass.taxId } : {}), ...(pass.vatId ? { vatId: pass.vatId } : {}) },
    points: [...(gig.agreed ? DEAL_POINTS.betrieb.map((text) => ({ who: "betrieb" as const, text, at: gig.agreed!.at })) : []), ...DEAL_POINTS.person.map((text) => ({ who: "person" as const, text, at: b.agreed?.at || b.at }))],
  };
  const deal: Deal = { ...body, sha: createHash("sha256").update(JSON.stringify(body)).digest("hex") };
  await putJson(path, { v: 1, at, sealed: seal("marktplatz", deal) });
  return deal;
}

export async function dealPdf(gigId: string, email: string): Promise<{ name: string; data: Buffer } | null> {
  const d = open<Deal>("marktplatz", (await getJson<Stored>(dealPath(gigId, email)))?.sealed);
  if (!d) return null;
  const eur = (n: number) => n.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
  const when = (iso: string) => new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", dateStyle: "short", timeStyle: "short" });
  const day = `${d.work.date.slice(8)}.${d.work.date.slice(5, 7)}.${d.work.date.slice(0, 4)}`;
  // Datum einmal, darunter alle Punkte. Wurden sie zu verschiedenen Zeiten bestätigt, steht jede Zeit für sich.
  const agreed = (who: "betrieb" | "person") => {
    const mine = d.points.filter((p) => p.who === who);
    return [...new Set(mine.map((p) => p.at))].map((at) => ({ left: `Am ${when(at)} Uhr`, sub: mine.filter((p) => p.at === at).map((p, i) => `${i + 1}. ${p.text}`).join("\n") }));
  };
  const data = await listPdf({
    title: "Auftragsbestätigung", account: `Nr. ${d.id}`, period: `Geschlossen am ${when(d.at)} Uhr`,
    groups: [
      { heading: "Wer", rows: [{ left: "Auftraggeber", right: d.client.firm, sub: d.client.by }, { left: "Auftragnehmer", right: d.worker.firm || d.worker.name, sub: `${d.worker.name}, ${d.worker.street}, ${d.worker.zip} ${d.worker.city}, ${d.worker.email}` }] },
      { heading: "Was", rows: [{ left: "Leistung", right: d.work.title }, { left: "Zeit", right: `${day}, ${d.work.start} bis ${d.work.end} Uhr` }, { left: "Ort", sub: d.work.place }, { left: "Ausführende", right: d.work.people.join(", ") }, { left: "Material", right: d.work.material ? "Ist vor Ort" : "Bringt der Auftragnehmer mit" }, { left: "Vergütung", right: eur(d.work.sum), sub: `${eur(d.work.pay.amount)} ${d.work.pay.type === "stunde" ? "je Person und Stunde" : "je Person, Festpreis"}. Abgerechnet wird direkt per Rechnung.` }, { left: "Umsatzsteuer", sub: "Kleinunternehmer weisen keine aus. Sonst gilt in Deutschland: Erbringt der Auftraggeber selbst nachhaltig Gebäudereinigung, schuldet er die Umsatzsteuer (§ 13b UStG). Im Zweifel hilft das Steuerbüro." }, ...(d.work.note ? [{ left: "Ergebnis und Hinweise", sub: d.work.note }] : [])] },
      // Nur was wirklich bestätigt wurde: ältere Aufträge haben diesen Punkt nicht.
      { heading: "Vom Auftraggeber bestätigt", rows: agreed("betrieb") },
      { heading: "Vom Auftragnehmer bestätigt", rows: agreed("person") },
    ],
    notice: `Stundello vermittelt nur und ist nicht Vertragspartner. Prüfsumme ${d.sha.slice(0, 24)}`,
  });
  return { name: `Auftrag-${d.id}.pdf`, data };
}

/** Alle Belege, für die Jahresmeldung des Betreibers. */
export async function allDeals(): Promise<Deal[]> {
  return (await listJson<Stored>("tmax/market/deals/")).map((s) => open<Deal>("marktplatz", s.sealed)).filter((d): d is Deal => Boolean(d));
}
