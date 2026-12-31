#!/usr/bin/env node
/**
 * Anstellung und Vertrag beim Einladen (J1 bis J4, 31.12.2026) gegen einen laufenden Server, nur mit Testadressen.
 *   BASE=http://localhost:3113 node scripts/anstellung-check.mjs
 */
import { deflateSync } from "node:zlib";

const BASE = (process.env.BASE || "http://localhost:3113").replace(/\/$/, "");
let bad = 0;
const step = (name, ok, extra = "") => { console.log(`${ok ? "ok    " : "FEHLT "}${name}${!ok && extra ? ` (${typeof extra === "string" ? extra : JSON.stringify(extra).slice(0, 300)})` : ""}`); if (!ok) bad += 1; };
const call = async (method, path, cookie, body) => {
  const r = await fetch(BASE + path, { method, headers: { "Content-Type": "application/json", ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const type = r.headers.get("content-type") || "";
  return { status: r.status, type, data: type.includes("json") ? await r.json().catch(() => ({})) : Buffer.from(await r.arrayBuffer()), cookie: (r.headers.get("set-cookie") || "").split(";")[0] };
};
const stamp = Date.now().toString(36);
const mail = (n) => `${n}-12-${stamp}@test.local`;
async function register(name, email) {
  const { data } = await call("POST", "/api/auth/code/request", null, { email });
  return (await call("POST", "/api/auth/register", null, { name, email, code: data.devCode })).cookie;
}
async function login(email) {
  const { data } = await call("POST", "/api/auth/code/request", null, { email });
  const r = await call("POST", "/api/auth/code/verify", null, { email, code: data.devCode });
  return r.cookie;
}
// Ein echtes kleines PNG, groß genug für die Prüfung auf eine gezeichnete Unterschrift.
const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc = (b) => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (t, d) => { const l = Buffer.alloc(4), e = Buffer.alloc(4), b = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(b)); return Buffer.concat([l, b, e]); };
const W = 120, H = 40, raw = Buffer.alloc((W * 4 + 1) * H);
for (let i = 0; i < raw.length; i++) raw[i] = i % (W * 4 + 1) === 0 ? 0 : (i * 2654435761) >>> 24;
const head = Buffer.alloc(13); head.writeUInt32BE(W, 0); head.writeUInt32BE(H, 4); head[8] = 8; head[9] = 6;
const png = "data:image/png;base64," + Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", head), chunk("IDAT", deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]).toString("base64");

const chef = await register("Clara Chefin", mail("chef"));
const firma = (await call("POST", "/api/company", chef, { action: "create", name: "Glanz und Gloria" })).data.company;
await call("POST", "/api/sites", chef, { name: "Praxis Sommer", address: "Hauptstr. 5, 84028 Landshut" });
step("Firma steht", Boolean(firma?.id));

/* 1. Neue Person: Angebot und Vertrag gleich hinterher */
const anna = mail("anna");
const neu = await call("POST", "/api/admin/members", chef, { name: "Anna Berger", email: anna });
step("Neue Person eingeladen", neu.status === 201, neu.data);
const angebot = await call("POST", "/api/employment", chef, { email: anna, hourlyRate: 14.6, kind: "Minijob", hoursPerWeek: 10, startDate: "2027-01-04", mode: "angebot", quiet: true });
step("Angebot raus", angebot.status === 200 && angebot.data.employment.status === "angeboten", angebot.data);
const vorlagen = (await call("GET", "/api/agreements", chef)).data;
const mini = vorlagen.templates.find((t) => t.id === "minijob");
step("Vorlage Minijob mit Namen der Lücken", mini && mini.blanks.includes("Stundenlohn in Euro") && mini.blanks.includes("Beginn"), mini?.blanks);
const text = mini.text.replace("{{person}}", "Anna Berger").replace(/_{4,}/g, "Angabe");
const vertrag = await call("POST", "/api/agreements", chef, { to: anna, title: "Arbeitsvertrag Minijob Anna Berger", text, templateId: "minijob", siteName: "Praxis Sommer" });
step("Vertrag raus, hängt am Objekt", vertrag.status === 201 && vertrag.data.agreement.siteName === "Praxis Sommer", vertrag.data);
const annaC = await login(anna);
let stand = (await call("GET", "/api/employment", annaC)).data;
step("Bevor es losgeht: Angebot und Vertrag warten", stand.employment?.status === "angeboten" && stand.vertraege?.length === 1 && !stand.vertraege[0].papier && !stand.vertraege[0].unterschrieben, stand);
await call("POST", "/api/employment", chef, { action: "startRule", startNachUnterschrift: true });
const zu = await call("POST", "/api/shifts", annaC, { label: "Praxis Sommer" });
step("Ohne Unterschrift startet nichts", zu.status === 409 && zu.data.reason === "unterschrift", zu.data);
step("Leeres Bild wird abgelehnt", (await call("POST", "/api/employment", annaC, { action: "sign", name: "Anna Berger", image: "data:image/png;base64,AAAA" })).status === 400);
const ja = await call("POST", "/api/employment", annaC, { action: "sign", name: "Anna Berger", image: png });
step("Anstellung mit dem Finger bestätigt", ja.status === 200 && ja.data.employment.status === "unterschrieben" && !("image" in ja.data.employment), ja.data);
const liste = (await call("GET", `/api/archiv/nachweise?person=${encodeURIComponent(anna)}`, chef)).data;
const e = liste.nachweise?.find((n) => n.id.startsWith("e."));
const pdf = e && (await call("GET", `/api/archiv/nachweise?person=${encodeURIComponent(anna)}&id=${e.id}`, chef));
step("Leitung lädt das PDF mit Unterschrift", pdf?.type === "application/pdf" && pdf.data.includes("/Subtype /Image"), pdf?.type);
const v = vertrag.data.agreement;
const s1 = await call("PATCH", "/api/agreements", annaC, { id: v.id, version: 1, action: "sign", image: png });
step("Vertrag unterschrieben, Leitung fehlt noch", s1.status === 200 && s1.data.agreement.status === "open", s1.data);
step("Zweimal tippen unterschreibt nur einmal", (await call("PATCH", "/api/agreements", annaC, { id: v.id, version: 1, action: "sign", image: png })).status === 409);
stand = (await call("GET", "/api/employment", annaC)).data;
step("Stand zeigt: unterschrieben", stand.vertraege[0]?.unterschrieben === true, stand.vertraege);
const s2 = await call("PATCH", "/api/agreements", chef, { id: v.id, version: 1, action: "sign", image: png });
step("Leitung unterschreibt: fertig", s2.data.agreement?.status === "signed", s2.data);
const vp = await call("GET", `/api/agreements/pdf?id=${v.id}`, annaC);
step("PDF des Vertrags für die Person", vp.type === "application/pdf" && vp.data.length > 5000, vp.type);
const post = (await call("GET", "/api/notifications", chef)).data.notifications || [];
step("Leitung: Nachricht zur Anstellung mit Verweis", post.some((n) => n.ref?.type === "employment" && n.ref.email === anna), post.map((n) => n.title));
step("Leitung: Nachricht zum Vertrag mit Verweis", post.some((n) => n.ref?.type === "agreement" && /unterschrieben/.test(n.title)));
const prot = JSON.stringify((await call("GET", "/api/admin/protocol/feed", chef)).data);
step("Beides steht im Protokoll", /hat den Arbeitsvertrag unterschrieben/.test(prot) && /Unterschrieben: Arbeitsvertrag Minijob Anna Berger/.test(prot), prot.slice(0, 200));

/* 2. Bestehendes Konto: Angaben und Vertrag hängen an der Einladung */
const ben = mail("ben"), benC = await register("Ben Kaya", ben);
const inv = (await call("POST", "/api/company", chef, { action: "invite", email: ben, role: "worker", site: "" })).data;
step("Einladung mit Kennung", Boolean(inv.token), inv);
const haengt = await call("POST", `/api/invite/${inv.token}/anstellung`, chef, { art: "teilzeit", stundenlohn: 15.2, stundenJeWoche: 20, beginn: "2027-02-01", befristet: false, vertrag: { title: "Arbeitsvertrag Teilzeit Ben Kaya", text: "Zwischen Glanz und Gloria und Ben Kaya wird ein Vertrag geschlossen.\n\n§ 1 Beginn\nAb 01.02.2027." } });
step("Vertrag hängt an der Einladung", haengt.status === 200 && haengt.data.vertrag === true, haengt.data);
step("Fremde sehen die Angaben nicht", (await call("GET", `/api/invite/${inv.token}/anstellung`, annaC)).status === 404);
step("Vor dem Annehmen kommt nichts an", !((await call("GET", "/api/notifications", benC)).data.notifications || []).some((n) => n.kind === "agreement"));
step("Angenommen", (await call("POST", `/api/invite/${inv.token}`, benC, {})).status === 200);
const [b1, b2] = await Promise.all([call("GET", "/api/employment", benC), call("GET", "/api/employment", benC)]);
step("Angebot und Vertrag sind da", b1.data.employment?.status === "angeboten" && b1.data.employment.hourlyRate === 15.2 && b1.data.vertraege?.length === 1, b1.data);
step("Nichts doppelt", b2.data.vertraege?.length === 1 && ((await call("GET", "/api/notifications", benC)).data.notifications || []).filter((n) => n.kind === "agreement").length === 1);

/* 3. Befristet: nur Papier */
const cem = mail("cem"), cemC = await register("Cem Aydin", cem);
const inv3 = (await call("POST", "/api/company", chef, { action: "invite", email: cem, role: "worker", site: "" })).data;
const b3 = await call("POST", `/api/invite/${inv3.token}/anstellung`, chef, { art: "teilzeit", stundenlohn: 15, stundenJeWoche: 20, beginn: "2027-02-01", befristet: true, befristetBis: "2027-07-31", vertrag: { title: "Arbeitsvertrag Teilzeit Cem Aydin", text: "Zwischen Glanz und Gloria und Cem Aydin wird ein Vertrag geschlossen.\n\n§ 1 Beginn\nAb 01.02.2027." } });
await call("POST", `/api/invite/${inv3.token}`, cemC, {});
const c1 = (await call("GET", "/api/employment", cemC)).data;
step("Befristet: kein Angebot zum Tippen, Vertrag nur auf Papier", b3.status === 200 && !c1.employment && c1.vertraege?.[0]?.papier === true, c1);
const nein = await call("PATCH", "/api/agreements", cemC, { id: c1.vertraege[0].id, version: 1, action: "sign", image: png });
step("Befristet lässt sich nicht online unterschreiben", nein.status === 409, nein.data);

const cv = c1.vertraege[0].id;
step("Kraft kann Papier nicht selbst abhaken", (await call("PATCH", "/api/agreements", cemC, { id: cv, version: 1, action: "paper" })).status === 403);
step("Ohne Papier-Unterschrift startet nichts", (await call("POST", "/api/shifts", cemC, { label: "Praxis Sommer" })).status === 409);
const pp = await call("PATCH", "/api/agreements", chef, { id: cv, version: 1, action: "paper" });
step("Leitung vermerkt die Unterschrift auf Papier", pp.status === 200 && pp.data.agreement.status === "signed", pp.data);
const c2 = (await call("GET", "/api/employment", cemC)).data;
step("Danach gilt der Lohn aus dem Papiervertrag", c2.employment?.status === "manuell" && c2.employment.hourlyRate === 15 && c2.fertig === true, c2);
step("Und die Schicht startet", [200, 201].includes((await call("POST", "/api/shifts", cemC, { label: "Praxis Sommer" })).status));
step("Normaler Vertrag geht nicht als Papier durch", (await call("PATCH", "/api/agreements", chef, { id: b1.data.vertraege[0].id, version: 1, action: "paper" })).status === 400);

/* 4. Eigenes PDF */
const dana = mail("dana");
await call("POST", "/api/admin/members", chef, { name: "Dana Wolf", email: dana });
const pdfBytes = vp.data.toString("base64");
const up = await call("POST", "/api/documents", chef, { upload: crypto.randomUUID(), index: 0, total: 1, fileName: "Vertrag.pdf", type: "application/pdf", data: pdfBytes, forSign: true });
step("PDF hochgeladen", Boolean(up.data.fileId), up.data);
const danaC = await login(dana);
step("Kraft kann nichts zum Unterschreiben hochladen", (await call("POST", "/api/documents", danaC, { upload: crypto.randomUUID(), index: 0, total: 1, fileName: "Vertrag.pdf", type: "application/pdf", data: pdfBytes, forSign: true })).status === 403);
const d1 = await call("POST", "/api/agreements", chef, { to: dana, title: "Arbeitsvertrag Dana", fileId: up.data.fileId, limited: false });
step("PDF geht zum Unterschreiben raus", d1.status === 201 && d1.data.agreement.file?.name === "Vertrag.pdf", d1.data);
step("Fremde Datei geht nicht", (await call("POST", "/api/agreements", chef, { to: dana, title: "X", fileId: crypto.randomUUID(), limited: false })).status === 400);
await call("PATCH", "/api/agreements", danaC, { id: d1.data.agreement.id, version: 1, action: "sign", image: png });
const danaNach = (await call("GET", `/api/agreements/pdf?id=${d1.data.agreement.id}`, danaC));
step("PDF enthält Vertrag und Unterschriftenblatt", danaNach.data.length > pdfBytes.length * 0.75, String(danaNach.data.length));
const wartet = await call("POST", "/api/shifts", danaC, { label: "Praxis Sommer" });
step("Person hat unterschrieben: Sperre nennt die Leitung", wartet.status === 409 && /deiner Leitung/.test(wartet.data.error), wartet.data);

console.log(bad ? `\n${bad} FEHLT` : "\nAlles ok");
process.exit(bad ? 1 : 0);
