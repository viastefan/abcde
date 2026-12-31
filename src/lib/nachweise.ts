/**
 * Die Karte der Person (M1, Stefan 30.12.2026): unter ihrer Kontonummer sammeln sich die Nachweise. Unterschriebene Verträge,
 * fotografierte Papier-Verträge, freigegebene Stundenzettel je Monat, Bestätigungen (Einladung angenommen, Belehrungen).
 *
 * Wer sieht was: Die Person alles, auch von früheren Arbeitgebern. Die Leitung nur, was zur eigenen Firma gehört
 * (`nur` = Firmen-Kennung). Lohn- und Vertragsinhalte gehen NIE an ein Sprachmodell: kein KI-Weg liest diese Datei.
 *
 * Gespeichert werden nur hochgeladene Unterlagen (verschlüsselt, lib/secretbox). Alles andere wird beim Abruf aus den
 * vorhandenen Daten gelesen und als PDF frisch gebaut, es gibt also keine zweite Fassung, die veralten kann.
 */
import { randomUUID } from "crypto";
import { PDFDocument } from "pdf-lib";
import { textDocPdf } from "@/app/api/templates/doc-pdf";
import { agreementPdf, agreementScan } from "./agreement-pdf";
import { listAgreements, paperNote, readAgreement } from "./agreements";
import { listAmendments } from "./amendments";
import { isLocked, effectiveApproved } from "./approval";
import { findUser } from "./auth";
import { fileData, fileMeta } from "./chat-files";
import { companyById, companyOfUser } from "./company";
import { documentPath, listDocuments } from "./documents";
import { shiftsPdf } from "./pdf";
import { sealPdf } from "./pdf-proof";
import { open, seal } from "./secretbox";
import { deleteJson, getJson, listJson, localFilePath, putJson, readBlobFile } from "./store";
import type { CompanyDocument, CompanyInvite, Shift, StoredUser } from "./types";
import { getEmployment, employmentActive, employmentSign } from "./wages";
import { shiftsAt } from "./workdata";

export type NachweisArt = "vertrag" | "papiervertrag" | "stundenzettel" | "bestaetigung" | "belehrung" | "unterlage";
export const UPLOAD_ARTEN: NachweisArt[] = ["papiervertrag", "belehrung", "unterlage"];

export type Nachweis = {
  id: string;
  art: NachweisArt;
  titel: string;
  /** ISO-Zeitpunkt oder YYYY-MM-DD */
  datum: string;
  von: string;
  companyId: string;
  firma: string;
  /** Nur bei Uploads: für welche verlangte Unterlage. */
  fuer?: string;
  /** YYYY-MM bei Stundenzetteln. */
  monat?: string;
};

export type Upload = { id: string; art: NachweisArt; titel: string; datum: string; companyId: string; firma: string; vonEmail: string; vonName: string; at: string; fuer?: string; typ: "bilder" | "pdf"; seiten: number };

const enc = (v: string) => encodeURIComponent(v.toLowerCase());
const uploadDir = (email: string) => `tmax/nachweise/${enc(email)}/`;
const metaPath = (email: string, id: string) => `${uploadDir(email)}${id}.json`;
const filePath = (email: string, id: string) => `tmax/nachweise-datei/${enc(email)}/${id}.json`;
const UUID = /^[a-f0-9-]{36}$/;
const ARBEIT = /arbeits|minijob|teilzeit|vollzeit|werkstudent|mitarbeit/i;
const BELEHRUNG = /belehr|unterweis|datenschutz|verschwiegen/i;

export const listUploads = (email: string) => listJson<Upload>(uploadDir(email));

/** Ein unterschriebener Arbeitsvertrag als Vereinbarung oder ein von der Leitung abgelegter Papiervertrag (für J4). */
export async function hatPapierOderUnterschrift(companyId: string, email: string): Promise<boolean> {
  const mail = email.toLowerCase();
  if ((await listAgreements(companyId)).some((a) => a.status === "signed" && a.person.email === mail && a.person.role === "worker" && ARBEIT.test(a.title))) return true;
  if ((await listUploads(mail)).some((u) => u.companyId === companyId && u.art === "papiervertrag" && u.vonEmail !== mail)) return true;
  // Von der Leitung unter „Dokumente" abgelegt (Papier fotografiert): zählt genauso, selbst Hochgeladenes nie.
  return (await listDocuments(companyId)).some((d) => (d.ownerEmail || "").toLowerCase() === mail && d.uploadedBy.toLowerCase() !== mail && ARBEIT.test(d.title));
}

const invitesUsedBy = async (email: string) =>
  (await listJson<CompanyInvite>("tmax/invites/")).flatMap((i) => i.usedBy.filter((u) => u.email === email).map((u) => ({ invite: i, at: u.at })));

const berlinMonth = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit" }).format(new Date(iso)).slice(0, 7);
const monthName = (m: string) => new Date(`${m}-15T12:00:00Z`).toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
/** Nur Schichten dieser Firma; Alt-Daten ohne Kennung zählen zu genau einer (`home`), nie doppelt und nie zu einer fremden. */
const approvedIn = async (companyId: string, email: string, home: string | undefined) =>
  effectiveApproved((await shiftsAt(companyId, email)).filter((s) => (s.companyId || home) === companyId && isLocked(s)));

/** Alle Nachweise einer Person, neueste zuerst. `nur`: die Sicht der Leitung dieser Firma. */
export async function nachweiseVon(person: StoredUser, nur?: string): Promise<Nachweis[]> {
  const mail = person.email.toLowerCase();
  const [uploads, invites, current] = await Promise.all([listUploads(mail), invitesUsedBy(mail), companyOfUser(person)]);
  const ids = nur
    ? [nur]
    : [...new Set([current?.id, person.homeCompanyId, ...(person.memberships || []).map((m) => m.companyId), ...uploads.map((u) => u.companyId), ...invites.map((i) => i.invite.companyId)].filter((x): x is string => Boolean(x)))];
  const home = person.homeCompanyId || current?.id;
  const out: Nachweis[] = [];
  for (const cid of ids) {
    const company = await companyById(cid);
    const firma = company?.name || uploads.find((u) => u.companyId === cid)?.firma || "";
    const add = (n: Omit<Nachweis, "companyId" | "firma">) => out.push({ ...n, companyId: cid, firma });
    for (const u of uploads.filter((x) => x.companyId === cid)) add({ id: `u.${u.id}`, art: u.art, titel: u.titel, datum: u.datum, von: u.vonName, ...(u.fuer ? { fuer: u.fuer } : {}) });
    if (!company) continue;
    for (const { invite, at } of invites.filter((i) => i.invite.companyId === cid)) add({ id: `j.${cid}.${invite.id}`, art: "bestaetigung", titel: "Einladung angenommen", datum: at, von: invite.createdByName });
    for (const a of await listAgreements(cid)) {
      // Auf Papier unterschrieben: der Beleg ist das abgelegte Foto, nicht der leere Vordruck.
      if (a.status !== "signed" || a.person.email !== mail || paperNote(a.title, a.text, a.limited)) continue;
      add({ id: `a.${cid}.${a.id}`, art: BELEHRUNG.test(a.title) ? "belehrung" : "vertrag", titel: a.title, datum: a.updatedAt, von: firma });
    }
    // Was die Person selbst (oder die Leitung für sie) als persönliches Dokument abgelegt hat, etwa das Foto des
    // Papier-Vertrags aus der App: dieselbe Datei, kein zweites Hochladen (Stefan, 30.12.2026, 03:59).
    for (const d of await listDocuments(cid)) {
      if ((d.ownerEmail || "").toLowerCase() !== mail) continue;
      add({ id: `d.${cid}.${d.id}`, art: ARBEIT.test(d.title) || /vertrag/i.test(d.title) ? "papiervertrag" : "unterlage", titel: d.title, datum: d.createdAt, von: d.uploadedByName });
    }
    const e = await getEmployment(cid, mail);
    if (e && employmentActive(e)) add({ id: `e.${cid}`, art: "vertrag", titel: e.status === "manuell" ? "Arbeitsvertrag, von Hand eingetragen" : "Arbeitsvertrag", datum: e.signedAt || e.at, von: e.byName });
    for (const c of await listAmendments(cid, mail)) if (c.status === "angenommen") add({ id: `c.${cid}.${c.id}`, art: "vertrag", titel: "Vertragsänderung", datum: c.decidedAt || c.at, von: c.byName });
    const months = new Map<string, Shift[]>();
    for (const s of await approvedIn(cid, mail, home)) months.set(berlinMonth(s.startAt), [...(months.get(berlinMonth(s.startAt)) || []), s]);
    for (const [m, list] of months) {
      const last = list.map((s) => s.approval!).sort((a, b) => b.at.localeCompare(a.at))[0];
      add({ id: `z.${cid}.${m}`, art: "stundenzettel", titel: `Stundenzettel ${monthName(m)}`, datum: last.at, von: (await findUser(last.by))?.name || firma, monat: m });
    }
  }
  return out.sort((a, b) => b.datum.localeCompare(a.datum));
}

const de = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", year: "numeric" });
const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const slug = (t: string) => t.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "nachweis";

/** PDF zu einem Nachweis. Nur was in der Liste derselben Sicht steht, sonst null. */
export async function nachweisPdf(person: StoredUser, id: string, nur?: string): Promise<{ data: Buffer; name: string } | null> {
  const n = (await nachweiseVon(person, nur)).find((x) => x.id === id);
  if (!n) return null;
  const mail = person.email.toLowerCase();
  const name = `${slug(n.titel)}.pdf`;
  const [type, , ref] = id.split(".");
  const doc = (input: Omit<Parameters<typeof textDocPdf>[0], "issuer" | "title">) => textDocPdf({ issuer: n.firma, title: n.titel, ...input });
  if (type === "u") {
    const uid = id.slice(2);
    const meta = await getJson<Upload>(metaPath(mail, uid));
    const pages = open<string[]>("nachweis", (await getJson<{ data: string }>(filePath(mail, uid)))?.data);
    if (!meta || !pages?.length) return null;
    return { data: meta.typ === "pdf" ? Buffer.from(pages[0], "base64") : await sealPdf(await bilderDoc(pages), "nachweis"), name };
  }
  if (type === "d") {
    const d = await getJson<CompanyDocument>(documentPath(n.companyId, ref));
    if (!d || (d.ownerEmail || "").toLowerCase() !== mail) return null;
    let data: Buffer | null = null;
    if (d.fileId) {
      const meta = await fileMeta(n.companyId, d.fileId);
      data = meta ? await fileData(meta) : null;
    } else {
      data = await gespeicherteDatei(d.fileUrl || "");
    }
    if (!data) return null;
    if (/pdf/i.test(d.contentType)) return { data, name };
    if (/png|jpe?g/i.test(d.contentType)) return { data: await sealPdf(await bilderDoc([data.toString("base64")]), "nachweis"), name };
    return null;
  }
  if (type === "j") return { data: await doc({ rows: [{ left: "Person", right: person.name }, { left: "Angenommen am", right: de(n.datum) }, { left: "Eingeladen von", right: n.von }] }), name };
  if (type === "z") {
    const month = ref;
    const home = person.homeCompanyId || (await companyOfUser(person))?.id;
    const list = (await approvedIn(n.companyId, mail, home)).filter((s) => berlinMonth(s.startAt) === month).sort((a, b) => a.startAt.localeCompare(b.startAt));
    const [y, m] = month.split("-").map(Number);
    return { data: await shiftsPdf(list, `${month}-01`, `${month}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, "0")}`, { title: "Freigegebener Stundenzettel", account: `${person.name}, ${n.firma}` }), name };
  }
  if (type === "e") {
    const e = await getEmployment(n.companyId, mail);
    if (!e) return null;
    // Nach einer Vertragsänderung stehen hier neue Bedingungen: die alte Unterschrift gehört nicht darunter.
    const sign = e.changedFrom ? undefined : await employmentSign(e);
    return {
      data: await doc({
        rows: [
          { left: "Person", right: person.name },
          { left: "Art", right: e.kind },
          { left: "Stundenlohn", right: euro(e.hourlyRate) },
          ...(e.hoursPerWeek ? [{ left: "Stunden je Woche", right: String(e.hoursPerWeek).replace(".", ",") }] : []),
          ...(e.startDate ? [{ left: "Beginn", right: de(e.startDate) }] : []),
          ...(e.signedAt ? [{ left: "Unterschrieben", right: `${e.signedName}, ${de(e.signedAt)}` }] : [{ left: "Eingetragen", right: `${e.byName}, ${de(e.at)}` }]),
        ],
        // Mit dem Finger unterschrieben (J3): das Bild steht im PDF, daneben die Firma, die das Angebot geschickt hat.
        ...(sign ? { signatures: [{ label: n.firma, name: e.byName, at: e.at }, { label: person.name, name: e.signedName, at: e.signedAt, image: sign }] } : {}),
        footnote: `Prüfsumme ${e.termsDigest.slice(0, 24)}.`,
      }),
      name,
    };
  }
  if (type === "c") {
    const c = (await listAmendments(n.companyId, mail)).find((x) => x.id === ref);
    if (!c) return null;
    return {
      data: await doc({
        rows: [{ left: "Person", right: person.name }, { left: "Gilt ab", right: de(c.from) }, { left: "Stundenlohn", right: `${euro(c.before.hourlyRate)} -> ${euro(c.after.hourlyRate)}` }, { left: "Art", right: `${c.before.kind} -> ${c.after.kind}` }, { left: "Zugestimmt", right: `${c.signedName || person.name}, ${de(c.decidedAt || c.at)}` }],
        text: c.reason,
        footnote: `Prüfsumme ${c.termsDigest.slice(0, 24)}.`,
      }),
      name,
    };
  }
  const a = await readAgreement(n.companyId, ref);
  if (!a) return null;
  // Mit dem eigenen PDF der Firma davor: sonst stünde hier nur das Blatt mit den Unterschriften.
  return { data: await agreementPdf(a, await agreementScan(a)), name };
}

/* ── Fotos und PDFs von Papier ────────────────────────────────────────── */

/** Liest eine über `putFile` abgelegte Datei zurück: Data-URL, lokale Ablage (/api/files/…) oder Blob. */
async function gespeicherteDatei(url: string): Promise<Buffer | null> {
  const inline = /^data:[^;]+;base64,(.+)$/.exec(url);
  if (inline) return Buffer.from(inline[1], "base64");
  const rel = /^\/api\/files\/(tmax\/documents\/.+)$/.exec(url)?.[1];
  if (rel) {
    const local = localFilePath(decodeURI(rel));
    if (local) {
      const fs = await import(/* webpackIgnore: true */ "fs/promises");
      return fs.readFile(local).catch(() => null);
    }
    return (await readBlobFile(decodeURI(rel)))?.data ?? null;
  }
  return null;
}

async function bilderDoc(pages: string[]): Promise<PDFDocument> {
  const doc = await PDFDocument.create();
  for (const b64 of pages) {
    const raw = Buffer.from(b64, "base64");
    const img = raw[0] === 0x89 ? await doc.embedPng(raw) : await doc.embedJpg(raw);
    const [w, h] = img.width > img.height ? [841.89, 595.28] : [595.28, 841.89];
    const k = Math.min((w - 48) / img.width, (h - 48) / img.height);
    doc.addPage([w, h]).drawImage(img, { x: (w - img.width * k) / 2, y: (h - img.height * k) / 2, width: img.width * k, height: img.height * k });
  }
  return doc;
}

/** Höchstens 6 Fotos oder 1 PDF, zusammen 3 MB (mehr nimmt eine Anfrage nicht an). */
export const MAX_SEITEN = 6;
export const MAX_BYTES = 3_000_000;

export async function ladeHoch(input: {
  person: StoredUser; by: StoredUser; company: { id: string; name: string };
  art: unknown; titel: unknown; datum?: unknown; fuer?: unknown; seiten: unknown;
}): Promise<{ ok: true; upload: Upload } | { ok: false; error: string }> {
  const no = (error: string) => ({ ok: false as const, error });
  const art = UPLOAD_ARTEN.find((a) => a === input.art);
  if (!art) return no("Wähle, was das für eine Unterlage ist.");
  const titel = String(input.titel || "").trim().replace(/\s+/g, " ").slice(0, 100);
  if (!titel) return no("Gib der Unterlage einen Namen.");
  const list = Array.isArray(input.seiten) ? input.seiten : [];
  if (!list.length || list.length > MAX_SEITEN) return no("Bitte 1 bis 6 Fotos oder eine PDF schicken.");
  const pages: string[] = [];
  let bytes = 0, pdfs = 0;
  for (const item of list) {
    const m = typeof item === "string" ? /^data:(image\/jpeg|image\/png|application\/pdf);base64,([A-Za-z0-9+/]+=*)$/.exec(item) : null;
    if (!m) return no("Nur Fotos (JPG, PNG) oder PDF.");
    const raw = Buffer.from(m[2], "base64");
    bytes += raw.length;
    const magic = m[1] === "application/pdf" ? raw.subarray(0, 5).toString() === "%PDF-" : m[1] === "image/png" ? raw[0] === 0x89 && raw[1] === 0x50 : raw[0] === 0xff && raw[1] === 0xd8;
    if (!magic) return no("Diese Datei lässt sich nicht lesen.");
    if (m[1] === "application/pdf") pdfs++;
    pages.push(m[2]);
  }
  if (bytes > MAX_BYTES) return no("Zu groß. Zusammen höchstens 3 MB.");
  if (pdfs && pages.length > 1) return no("Eine PDF bitte einzeln schicken.");
  if (!pdfs && !(await bilderDoc(pages).then(() => true, () => false))) return no("Dieses Foto lässt sich nicht lesen.");
  const now = new Date().toISOString();
  const upload: Upload = {
    id: randomUUID(), art, titel,
    datum: typeof input.datum === "string" && /^\d{4}-\d{2}-\d{2}$/.test(input.datum) ? input.datum : now,
    companyId: input.company.id, firma: input.company.name,
    vonEmail: input.by.email.toLowerCase(), vonName: input.by.name, at: now,
    ...(typeof input.fuer === "string" && input.fuer.trim() ? { fuer: input.fuer.trim().slice(0, 80) } : {}),
    typ: pdfs ? "pdf" : "bilder", seiten: pages.length,
  };
  await putJson(filePath(input.person.email, upload.id), { data: seal("nachweis", pages) });
  await putJson(metaPath(input.person.email, upload.id), upload);
  return { ok: true, upload };
}

async function drop(email: string, id: string) {
  await deleteJson(metaPath(email, id));
  await deleteJson(filePath(email, id));
}

/** Zurücknehmen darf nur, wer es hochgeladen hat; `nur`: die Leitung bleibt auch dabei in ihrer Firma. */
export async function loescheUpload(email: string, id: string, by: string, nur?: string): Promise<Upload | null> {
  const uid = id.replace(/^u\./, "");
  if (!UUID.test(uid)) return null;
  const u = await getJson<Upload>(metaPath(email, uid));
  if (!u || u.vonEmail !== by.toLowerCase() || (nur && u.companyId !== nur)) return null;
  await drop(email, uid);
  return u;
}

/** Beim Löschen des Kontos: die selbst hochgeladenen Unterlagen. Was die Firma abgelegt hat, ist ihr Beleg und bleibt. */
export async function dropNachweise(email: string): Promise<void> {
  for (const u of await listUploads(email)) if (u.vonEmail === email.toLowerCase()) await drop(email, u.id);
}
