#!/usr/bin/env node
/**
 * Datensicherung: holt alle Einträge aus dem privaten Vercel-Blob-Store und, wenn eingerichtet, aus der Datenbank, verschlüsselt sie und legt sie auf diesem Mac ab.
 * Anleitung: docs/datensicherung.md. Der Store wird beim Sichern nur gelesen.
 *
 *   node sicherung.mjs sichern [--wenn-faellig]     neuer Stand; mit --wenn-faellig nur, wenn der letzte über 20 Stunden alt ist
 *   node sicherung.mjs verbindung                   prüft nur den Schlüssel zum Speicher
 *   node sicherung.mjs datenbank                    prüft nur den Zugang zur Datenbank
 *   node sicherung.mjs zugang-sql                   Befehl für den SQL-Editor: legt den Zugang der Sicherung an, der nur lesen darf
 *   node sicherung.mjs liste                        vorhandene Stände
 *   node sicherung.mjs pruefen [--stand=…]          entschlüsselt alles und vergleicht die Prüfsummen
 *   node sicherung.mjs zurueck --nach=ORDNER        in einen leeren Ordner (läuft mit SCHIFTA_DATA_BACKEND=file)
 *   node sicherung.mjs zurueck --in-den-speicher    in den Store aus ZIEL_TOKEN; schreibt nur, was dort fehlt
 *     dazu: --stand=NAME  --nur=PFADANFANG  --probe (nur zählen)  --ueberschreiben (auch Vorhandenes ersetzen)
 *
 *     Ziel mit Datenbank: zusätzlich ZIEL_DATENBANK. Datensätze gehen dann in die Tabelle, Dateien in den Store.
 *
 * SICHERUNG_DATENBANK (oder Schlüsselbund): Adresse der Datenbank. Dann kommen die Datensätze von dort und aus dem Store nur noch
 * die Dateien, die in der Tabelle vermerkt sind. Alte Datensätze im Store bleiben außen vor.
 * Schlüssel kommen aus SICHERUNG_TOKEN und SICHERUNG_SCHLUESSEL (64 Hex-Zeichen), sonst aus dem Schlüsselbund.
 * Ablage (SICHERUNG_ORDNER, Standard ~/Stundello-Sicherung):
 *   staende/<Zeit>.sich   verschlüsselte Liste: Pfad → Inhalt, Typ, Änderungsstand
 *   inhalte/ab/<…>.sich   verschlüsselte Inhalte, jeder nur einmal. Dateinamen verraten nichts (HMAC).
 * Stände über 30 Tage werden gelöscht, damit gelöschte Konten auch hier verschwinden.
 */
import { execFileSync } from "node:child_process";
import { createCipheriv, createDecipheriv, createHash, createHmac, pbkdf2Sync, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { parseArgs } from "node:util";
import { get, list, put } from "@vercel/blob";

const ORDNER = process.env.SICHERUNG_ORDNER || join(homedir(), "Stundello-Sicherung");
const TAGE = 30, FAELLIG_NACH = 20 * 3600_000, MELDEN_NACH = 48 * 3600_000;
const STAENDE = join(ORDNER, "staende"), INHALTE = join(ORDNER, "inhalte"), SPERRE = join(ORDNER, ".laeuft");

const { positionals: [befehl], values: opt } = parseArgs({
  allowPositionals: true,
  options: {
    "wenn-faellig": { type: "boolean" }, stand: { type: "string" }, nach: { type: "string" }, nur: { type: "string" },
    "in-den-speicher": { type: "boolean" }, probe: { type: "boolean" }, ueberschreiben: { type: "boolean" },
  },
});

class Abbruch extends Error {}
const stop = (text) => { throw new Abbruch(text); };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── Schlüssel ─────────────────────────────────────────────────────────── */

function geheim(env, dienst) {
  if (process.env[env]?.trim()) return process.env[env].trim();
  if (process.platform !== "darwin") return "";
  try {
    return execFileSync("/usr/bin/security", ["find-generic-password", "-a", "stundello", "-s", dienst, "-w"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch { return ""; }
}
const storeVon = (t) => t.split("_")[3]?.toLowerCase();
function token() {
  const t = geheim("SICHERUNG_TOKEN", "stundello-sicherung-token");
  if (!/^vercel_blob_rw_[A-Za-z0-9]+_\w+$/.test(t)) stop("Der Schlüssel zum Speicher fehlt oder passt nicht (beginnt mit vercel_blob_rw_).");
  return t;
}
let teil;
function schluessel() {
  if (teil) return teil;
  const s = geheim("SICHERUNG_SCHLUESSEL", "stundello-sicherung-schluessel");
  if (!/^[0-9a-f]{64}$/i.test(s)) stop("Der Schlüssel der Sicherung fehlt (64 Zeichen, liegt im Schlüsselbund und in deiner Passwort-App).");
  const haupt = Buffer.from(s, "hex"), ab = (zweck) => createHmac("sha256", haupt).update(zweck).digest();
  return (teil = { inhalt: ab("stundello-sicherung-inhalt"), name: ab("stundello-sicherung-name") });
}
/** AES-256-GCM. Der Name der Datei ist mitgeprüft, vertauschte Dateien fallen auf. */
function zu(name, data) {
  const iv = randomBytes(12), c = createCipheriv("aes-256-gcm", schluessel().inhalt, iv).setAAD(Buffer.from(name));
  const body = Buffer.concat([c.update(data), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]);
}
function auf(name, roh) {
  const d = createDecipheriv("aes-256-gcm", schluessel().inhalt, roh.subarray(0, 12)).setAAD(Buffer.from(name));
  d.setAuthTag(roh.subarray(12, 28));
  return Buffer.concat([d.update(roh.subarray(28)), d.final()]);
}
const nameVon = (data) => createHmac("sha256", schluessel().name).update(data).digest("hex");

/* ── Ablage auf dem Mac ────────────────────────────────────────────────── */

function schreib(pfad, data) {
  mkdirSync(dirname(pfad), { recursive: true, mode: 0o700 });
  const tmp = `${pfad}.tmp`;
  writeFileSync(tmp, data, { mode: 0o600 });
  renameSync(tmp, pfad);
}
const inhaltPfad = (id) => join(INHALTE, id.slice(0, 2), `${id}.sich`);
const staende = () => (existsSync(STAENDE) ? readdirSync(STAENDE).filter((f) => f.endsWith(".sich")).map((f) => f.slice(0, -5)).sort() : []);
const zeitVon = (stand) => Date.parse(stand.replace(/T(\d\d)-(\d\d)-(\d\d)Z$/, "T$1:$2:$3Z"));
function lies(stand) {
  try { return JSON.parse(auf(stand, readFileSync(join(STAENDE, `${stand}.sich`))).toString("utf8")); } catch { return stop(`Der Stand ${stand} lässt sich nicht öffnen. Passt der Schlüssel der Sicherung?`); }
}
function inhalt(id) {
  const data = auf(id, readFileSync(inhaltPfad(id)));
  if (nameVon(data) !== id) throw new Error("Prüfsumme stimmt nicht");
  return data;
}
function sperren() {
  mkdirSync(ORDNER, { recursive: true, mode: 0o700 });
  if (existsSync(SPERRE)) {
    const pid = Number(readFileSync(SPERRE, "utf8"));
    let lebt = pid > 0;
    // Nach zwei Stunden gilt die Sperre nicht mehr: nach einem Neustart kann die Nummer einem anderen Programm gehören.
    if (lebt) try { process.kill(pid, 0); } catch { lebt = false; }
    if (lebt && Date.now() - statSync(SPERRE).mtimeMs < 2 * 3600_000) stop("Es läuft schon eine Sicherung.");
    rmSync(SPERRE, { force: true });
  }
  writeFileSync(SPERRE, String(process.pid), { flag: "wx" });
  process.on("exit", () => rmSync(SPERRE, { force: true }));
}

/* ── Speicher bei Vercel ───────────────────────────────────────────────── */

async function nochmal(fn) {
  for (let i = 0; ; i += 1) {
    const ab = new AbortController(), uhr = setTimeout(() => ab.abort(), 60_000);
    try { return await fn(ab.signal); } catch (e) { if (i >= 3) throw e; await wait(500 * 2 ** i); } finally { clearTimeout(uhr); }
  }
}
async function alle(t, prefix) {
  const out = new Map();
  let cursor;
  do {
    const seite = await nochmal((abortSignal) => list({ token: t, prefix, cursor, limit: 1000, abortSignal }));
    for (const b of seite.blobs) out.set(b.pathname, { url: b.url, groesse: b.size, marke: `${new Date(b.uploadedAt).getTime()}-${b.etag || b.size}` });
    cursor = seite.hasMore ? seite.cursor : undefined;
  } while (cursor);
  return out;
}
async function jeder(items, fn, breit = 8) {
  const queue = [...items];
  await Promise.all(Array.from({ length: breit }, async () => { while (queue.length) await fn(queue.shift()); }));
}

/* ── Datenbank (docs/speicher-datenbank.md) ────────────────────────────── */

async function datenbank(url, passwort) {
  if (!/^postgres(ql)?:\/\/\S+$/.test(url)) stop("Die Adresse der Datenbank passt nicht (beginnt mit postgresql://).");
  const { default: postgres } = await import("postgres");
  const lokal = /@(localhost|127\.0\.0\.1)[:/]/.test(url);
  return postgres(url, { ...(passwort ? { password: passwort } : {}), prepare: false, max: 4, idle_timeout: 5, connect_timeout: 15, ssl: lokal ? false : "require", onnotice: () => undefined });
}
/** Pfad → { datei, marke }. Inhalte kommen erst danach und nur, wenn sie sich geändert haben. */
async function zeilen(db) {
  const rows = await db`select path, raw is null as datei, updated_at::text as marke from stundello.records`;
  return new Map(rows.map((r) => [r.path, { datei: r.datei, marke: `db-${r.marke}` }]));
}
const imMuster = (pfad) => !opt.nur || pfad.startsWith(opt.nur);

/* ── Befehle ───────────────────────────────────────────────────────────── */

/** Für die Einrichtung: sagt, was am eingefügten Schlüssel nicht stimmt. Die Kennung des Speichers ist kein Geheimnis. */
async function verbindung() {
  const t = token();
  if (t.split("vercel_blob_rw_").length > 2) stop("Der Schlüssel wurde zweimal eingefügt. Bitte genau einmal.");
  let seite;
  try { seite = await list({ token: t, limit: 1, abortSignal: AbortSignal.timeout(20_000) }); } catch (e) {
    if (/access denied/i.test(e?.message)) stop(`Vercel lehnt diesen Schlüssel ab (Speicher ${storeVon(t)}, ${t.length} Zeichen). Bitte SICHERUNG_READ_WRITE_TOKEN neu und vollständig kopieren.`);
    if (/store does not exist/i.test(e?.message)) stop(`Den Speicher ${storeVon(t)} gibt es nicht. Bitte den Schlüssel neu kopieren.`);
    throw e;
  }
  const art = seite.blobs[0] && new URL(seite.blobs[0].url).hostname.split(".")[1];
  if (art === "public") stop("Dieser Schlüssel gehört zum alten, öffentlichen Speicher. Gebraucht wird der von stundello-privat.");
  console.log("Der Schlüssel passt.");
}

/** Der Befehl enthält nur die Prüfsumme (SCRAM-SHA-256), nie das Passwort. Mehrfach ausführbar. */
function zugangSql() {
  const passwort = geheim("SICHERUNG_DATENBANK_PASSWORT", "stundello-sicherung-datenbank-passwort");
  if (!/^[0-9a-f]{64}$/.test(passwort)) stop("Das Passwort des Zugangs fehlt.");
  const salz = randomBytes(16), runden = 4096, haupt = pbkdf2Sync(passwort, salz, runden, 32, "sha256");
  const mac = (text) => createHmac("sha256", haupt).update(text).digest();
  const summe = `SCRAM-SHA-256$${runden}:${salz.toString("base64")}$${createHash("sha256").update(mac("Client Key")).digest("base64")}:${mac("Server Key").toString("base64")}`;
  console.log(`-- Stundello: Zugang der Datensicherung, darf nur lesen
do $x$ begin
  if not exists (select 1 from pg_roles where rolname = 'stundello_sicherung') then create role stundello_sicherung; end if;
  if not exists (select 1 from pg_policies where schemaname = 'stundello' and tablename = 'records' and policyname = 'sicherung_liest') then
    create policy sicherung_liest on stundello.records for select to stundello_sicherung using (true);
  end if;
end $x$;
alter role stundello_sicherung with login password '${summe}';
grant usage on schema stundello to stundello_sicherung;
grant select on stundello.records to stundello_sicherung;`);
}

/** Für die Einrichtung: Zugang zur Datenbank prüfen, es wird nur gezählt. */
async function pruefeDatenbank() {
  const url = geheim("SICHERUNG_DATENBANK", "stundello-sicherung-datenbank");
  const db = await datenbank(url, geheim("SICHERUNG_DATENBANK_PASSWORT", "stundello-sicherung-datenbank-passwort"));
  try {
    const [{ n }] = await db`select count(*)::int as n from stundello.records`;
    console.log(`Der Zugang zur Datenbank passt. Dort liegen ${n} Einträge.`);
  } catch (e) {
    if (e?.code === "28P01" || /password|authentication|user not found/i.test(e?.message)) stop("Die Datenbank kennt den Zugang der Sicherung noch nicht.");
    throw e;
  } finally { await db.end({ timeout: 5 }); }
}

async function sichern() {
  const davor = staende().at(-1);
  if (opt["wenn-faellig"] && davor && Date.now() - zeitVon(davor) < FAELLIG_NACH) return;
  sperren();
  const url = geheim("SICHERUNG_DATENBANK", "stundello-sicherung-datenbank");
  const t = token(), store = `${storeVon(t)}${url ? "+datenbank" : ""}`;
  schluessel();
  const alt = davor ? lies(davor) : null;
  const vergleich = alt?.store === store ? alt.eintraege : {};
  let jetzt = await alle(t);
  const db = url ? await datenbank(url, geheim("SICHERUNG_DATENBANK_PASSWORT", "stundello-sicherung-datenbank-passwort")) : null, tabelle = db ? await zeilen(db) : new Map();
  const saetze = [...tabelle].filter(([, z]) => !z.datei);
  if (db) jetzt = new Map([...jetzt].filter(([p]) => tabelle.get(p)?.datei));
  if (!jetzt.size && !saetze.length) stop("Der Speicher ist leer. Es wurde nichts gesichert, vorhandene Stände bleiben.");

  const eintraege = {};
  let neu = 0, bytes = 0, fehler = 0, letzter = "";
  await jeder(jetzt, async ([pfad, b]) => {
    const war = Object.hasOwn(vergleich, pfad) ? vergleich[pfad] : null;
    if (war?.marke === b.marke && existsSync(inhaltPfad(war.id))) { eintraege[pfad] = war; return; }
    try {
      const datei = await nochmal(async (abortSignal) => {
        const res = await get(b.url, { token: t, access: "private", useCache: false, abortSignal });
        if (!res) return null;
        if (res.statusCode !== 200 || !res.stream) throw new Error(`Speicher antwortet mit ${res.statusCode}`);
        return { data: Buffer.from(await new Response(res.stream).arrayBuffer()), typ: res.blob.contentType || "application/octet-stream" };
      });
      if (!datei) return; // seit dem Auflisten gelöscht
      const id = nameVon(datei.data);
      if (!existsSync(inhaltPfad(id))) schreib(inhaltPfad(id), zu(id, datei.data));
      eintraege[pfad] = { id, typ: datei.typ, groesse: datei.data.length, marke: b.marke };
      neu += 1; bytes += datei.data.length;
    } catch (e) { fehler += 1; letzter = String(e?.message || e).slice(0, 160); }
  });
  // Datensätze aus der Tabelle, Geändertes in Portionen.
  const geaendert = [];
  for (const [pfad, z] of saetze) {
    const war = Object.hasOwn(vergleich, pfad) ? vergleich[pfad] : null;
    if (war?.marke === z.marke && existsSync(inhaltPfad(war.id))) eintraege[pfad] = war; else geaendert.push(pfad);
  }
  for (let i = 0; i < geaendert.length; i += 200) {
    const rows = await db`select path, raw, updated_at::text as marke from stundello.records where path in ${db(geaendert.slice(i, i + 200))} and raw is not null`;
    for (const r of rows) {
      const data = Buffer.from(r.raw, "utf8"), id = nameVon(data);
      if (!existsSync(inhaltPfad(id))) schreib(inhaltPfad(id), zu(id, data));
      eintraege[r.path] = { id, typ: "application/json", groesse: data.length, marke: `db-${r.marke}`, satz: true };
      neu += 1; bytes += data.length;
    }
  }
  await db?.end();
  // Lieber kein Stand als ein lückenhafter: Beim nächsten Lauf geht es weiter.
  if (fehler) stop(`${fehler} Einträge ließen sich nicht lesen (${letzter}). Dieser Stand wurde nicht gespeichert.`);
  if (!Object.keys(eintraege).length) stop("Kein Eintrag war lesbar. Dieser Stand wurde nicht gespeichert.");

  const zeit = `${new Date().toISOString().slice(0, 19).replaceAll(":", "-")}Z`;
  schreib(join(STAENDE, `${zeit}.sich`), zu(zeit, Buffer.from(JSON.stringify({ store, eintraege }))));
  const zahl = Object.keys(eintraege).length, vorher = Object.keys(vergleich).length;
  console.log(`Gesichert: ${zahl} Einträge, davon ${neu} neu geholt (${(bytes / 1e6).toFixed(1)} MB). Stand ${zeit}.`);
  if (vorher >= 20 && zahl < vorher / 2) {
    melde(`Im Speicher sind plötzlich nur noch ${zahl} statt ${vorher} Einträge. Bitte nachsehen. Ältere Stände sind noch da.`);
    return; // jetzt nichts aufräumen
  }
  aufraeumen();
}

function aufraeumen() {
  const da = staende(), behalten = da.filter((s, i) => i === da.length - 1 || Date.now() - zeitVon(s) < TAGE * 86400_000);
  const weg = da.filter((s) => !behalten.includes(s));
  const gebraucht = new Set(behalten.flatMap((s) => Object.values(lies(s).eintraege).map((e) => e.id)));
  for (const s of weg) rmSync(join(STAENDE, `${s}.sich`));
  let n = 0;
  for (const fach of readdirSync(INHALTE)) for (const f of readdirSync(join(INHALTE, fach))) if (!gebraucht.has(f.replace(/\.sich$/, ""))) { rmSync(join(INHALTE, fach, f)); n += 1; }
  if (weg.length || n) console.log(`Aufgeräumt: ${weg.length} Stände über ${TAGE} Tage, ${n} Inhalte.`);
}

function waehle() {
  const da = staende();
  if (!da.length) stop(`In ${ORDNER} liegt noch keine Sicherung.`);
  if (opt.stand && !da.includes(opt.stand)) stop(`Den Stand ${opt.stand} gibt es nicht. Vorhanden: ${da.join(", ")}`);
  const stand = opt.stand || da.at(-1);
  return { stand, ...lies(stand) };
}

function pruefen() {
  const { stand, eintraege } = waehle();
  let gut = 0;
  const schlecht = [];
  for (const [pfad, e] of Object.entries(eintraege)) try { inhalt(e.id); gut += 1; } catch { schlecht.push(pfad); }
  for (const p of schlecht.slice(0, 20)) console.error(`BESCHÄDIGT ${p}`);
  console.log(`Stand ${stand}: ${gut} von ${gut + schlecht.length} Einträgen lesbar und unverändert.`);
  if (schlecht.length) stop("Die Sicherung ist beschädigt.");
}

async function zurueck() {
  if (Boolean(opt.nach) === Boolean(opt["in-den-speicher"])) stop("Bitte genau eines angeben: --nach=ORDNER oder --in-den-speicher.");
  const { stand, eintraege } = waehle();
  const auswahl = Object.entries(eintraege).filter(([p]) => !opt.nur || p.startsWith(opt.nur));
  if (!auswahl.length) stop("Dazu gibt es in diesem Stand keinen Eintrag.");
  let schreibe, vorhanden, db = null;
  if (opt.nach) {
    if (existsSync(opt.nach) && readdirSync(opt.nach).length) stop("Der Zielordner ist nicht leer.");
    vorhanden = new Set();
    schreibe = async (pfad, e) => {
      if (pfad.split(/[\\/]/).some((s) => s === ".." || !s)) throw new Error("Unzulässiger Pfad");
      schreib(join(opt.nach, pfad), inhalt(e.id));
    };
  } else {
    // Bewusst nie der Schlüssel aus dem Schlüsselbund: Das Ziel muss jedes Mal ausdrücklich genannt werden.
    const ziel = process.env.ZIEL_TOKEN?.trim() || "";
    if (!/^vercel_blob_rw_/.test(ziel)) stop("ZIEL_TOKEN fehlt (Schlüssel des Speichers, in den zurückgeholt wird).");
    const url = process.env.ZIEL_DATENBANK?.trim();
    if (!url && auswahl.some(([, e]) => e.satz)) stop("Dieser Stand kommt aus der Datenbank. ZIEL_DATENBANK fehlt (Adresse der Datenbank, in die zurückgeholt wird).");
    if (url) db = await datenbank(url, process.env.ZIEL_DATENBANK_PASSWORT?.trim());
    vorhanden = db ? new Map([...(await zeilen(db))].filter(([p]) => imMuster(p))) : await alle(ziel, opt.nur);
    schreibe = async (pfad, e) => {
      const data = inhalt(e.id);
      if (db && (e.satz || pfad.endsWith(".json"))) {
        const raw = data.toString("utf8");
        if (opt.ueberschreiben) await db`insert into stundello.records (path, raw) values (${pfad}, ${raw}) on conflict (path) do update set raw = excluded.raw, updated_at = now()`;
        else await db`insert into stundello.records (path, raw) values (${pfad}, ${raw}) on conflict (path) do nothing`;
        return;
      }
      await nochmal((abortSignal) => put(pfad, data, {
        token: ziel, access: "private", addRandomSuffix: false, allowOverwrite: Boolean(opt.ueberschreiben) || Boolean(db), contentType: e.typ, abortSignal,
        ...(pfad.endsWith(".json") ? { cacheControlMaxAge: 0 } : {}),
      }));
      if (db) await db`insert into stundello.records (path, raw) values (${pfad}, null) on conflict (path) do update set raw = null, updated_at = now()`;
    };
  }
  const offen = opt.ueberschreiben ? auswahl : auswahl.filter(([p]) => !vorhanden.has(p));
  const ersetzt = offen.filter(([p]) => vorhanden.has(p)).length;
  console.log(`Stand ${stand}: ${auswahl.length} Einträge, ${offen.length} zu schreiben (${ersetzt} ersetzen Vorhandenes), ${auswahl.length - offen.length} bleiben, wie sie sind.`);
  if (opt.probe) { await db?.end(); return console.log("Probe: nichts geschrieben."); }
  let fertig = 0, fehler = 0;
  await jeder(offen, async ([pfad, e]) => {
    try { await schreibe(pfad, e); fertig += 1; } catch (err) { fehler += 1; console.error("FEHLER", pfad, String(err?.message || err).slice(0, 160)); }
  });
  await db?.end();
  console.log(`Zurückgeholt: ${fertig}. Fehler: ${fehler}.`);
  if (fehler) stop("Nicht alles kam zurück. Der Befehl lässt sich wiederholen.");
}

function melde(text) {
  console.error(text);
  if (process.platform !== "darwin" || !opt["wenn-faellig"]) return;
  try { execFileSync("/usr/bin/osascript", ["-e", "on run a", "-e", "display notification (item 1 of a) with title \"Stundello Datensicherung\"", "-e", "end run", text]); } catch { /* Meldung ist nur Zugabe */ }
}

try {
  if (befehl === "sichern") await sichern();
  else if (befehl === "verbindung") await verbindung();
  else if (befehl === "datenbank") await pruefeDatenbank();
  else if (befehl === "zugang-sql") zugangSql();
  else if (befehl === "liste") for (const s of staende()) console.log(`${s}  ${Object.keys(lies(s).eintraege).length} Einträge`);
  else if (befehl === "pruefen") pruefen();
  else if (befehl === "zurueck") await zurueck();
  else stop("Befehle: sichern, verbindung, datenbank, zugang-sql, liste, pruefen, zurueck. Mehr in docs/datensicherung.md.");
} catch (e) {
  const text = e instanceof Abbruch ? e.message : `Fehler: ${String(e?.message || e).slice(0, 200)}`;
  const letzter = staende().at(-1);
  // Von selbst laufend (alle drei Stunden) erst stören, wenn seit zwei Tagen keine Sicherung gelang.
  if (!letzter || Date.now() - zeitVon(letzter) > MELDEN_NACH) melde(text); else console.error(text);
  process.exitCode = 1;
}
