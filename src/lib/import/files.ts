/**
 * Datei-Lesen für die Daten-Übernahme (13.12.2026) — ohne Fremd-Pakete:
 *   • CSV: Trennzeichen erkennen (; , Tab), Anführungszeichen, Zeilen-
 *     umbrüche in Feldern; Kodierung UTF-8 (mit/ohne BOM) und — wenn die
 *     Bytes kein gültiges UTF-8 sind — Windows-1252 (Excel-Export).
 *   • XLSX: ZIP-Inhaltsverzeichnis lesen, sharedStrings + erstes Blatt
 *     entpacken (zlib), Zellen inkl. leerer Spalten an die richtige Stelle.
 *   • XLSX schreiben (Vorlagen): ZIP ohne Kompression, CRC-32 selbst.
 *   • ICS (Kalender-Export/iCal-Feed): VEVENTs inkl. einfacher Serien.
 */
import { inflateRawSync } from "zlib";

export type Table = { headers: string[]; rows: string[][] };

/* ── Kodierung ─────────────────────────────────────────────────────── */

const CP1252: Record<number, string> = {
  0x80: "€", 0x82: "‚", 0x83: "ƒ", 0x84: "„", 0x85: "…", 0x86: "†", 0x87: "‡", 0x88: "ˆ",
  0x89: "‰", 0x8a: "Š", 0x8b: "‹", 0x8c: "Œ", 0x8e: "Ž", 0x91: "‘", 0x92: "’", 0x93: "“",
  0x94: "”", 0x95: "•", 0x96: "–", 0x97: "—", 0x98: "˜", 0x99: "™", 0x9a: "š", 0x9b: "›",
  0x9c: "œ", 0x9e: "ž", 0x9f: "Ÿ",
};

export function decodeText(buf: Buffer): string {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return buf.subarray(3).toString("utf8");
  if (buf[0] === 0xff && buf[1] === 0xfe) return buf.subarray(2).toString("utf16le");
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    let out = "";
    for (const b of buf) out += b >= 0x80 && b <= 0x9f ? CP1252[b] || "" : String.fromCharCode(b);
    return out;
  }
}

/* ── CSV ───────────────────────────────────────────────────────────── */

function detectDelimiter(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 5).join("\n");
  const counts = [";", ",", "\t"].map((d) => ({ d, n: head.split(d).length }));
  counts.sort((a, b) => b.n - a.n);
  return counts[0].n > 1 ? counts[0].d : ";";
}

export function parseCsv(text: string): string[][] {
  const delim = detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else quoted = false;
      } else cell += c;
      continue;
    }
    if (c === '"' && cell === "") quoted = true;
    else if (c === delim) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell !== "" || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => v.trim() !== ""));
}

/* ── ZIP (lesen) ───────────────────────────────────────────────────── */

function unzip(buf: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) {
      eocd = i;
      break;
    }
  }
  if (eocd < 0) throw new Error("Keine gültige Excel-Datei.");
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    const compSize = buf.readUInt32LE(p + 20);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nameLen).toString("utf8");
    p += 46 + nameLen + extraLen + commentLen;
    const lNameLen = buf.readUInt16LE(localOff + 26);
    const lExtraLen = buf.readUInt16LE(localOff + 28);
    const start = localOff + 30 + lNameLen + lExtraLen;
    const data = buf.subarray(start, start + compSize);
    if (data.length > 40 * 1024 * 1024) throw new Error("Datei ist zu groß.");
    files.set(name, method === 8 ? inflateRawSync(data) : Buffer.from(data));
  }
  return files;
}

function xmlUnescape(s: string): string {
  return s
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&amp;/g, "&");
}

function colIndex(ref: string): number {
  const letters = ref.replace(/[0-9]/g, "");
  let n = 0;
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/** Excel-Seriennummer → YYYY-MM-DD bzw. HH:MM (für Datums-/Zeit-Zellen). */
export function excelSerial(value: number): { date: string; time: string } {
  const ms = Math.round((value - 25569) * 86400000);
  const d = new Date(ms);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}

export function parseXlsx(buf: Buffer): string[][] {
  const files = unzip(buf);
  const shared: string[] = [];
  const ss = files.get("xl/sharedStrings.xml")?.toString("utf8");
  if (ss) {
    for (const si of ss.match(/<si>[\s\S]*?<\/si>/g) || []) {
      const parts = si.match(/<t[^>]*>([\s\S]*?)<\/t>/g) || [];
      shared.push(xmlUnescape(parts.map((t) => t.replace(/<t[^>]*>|<\/t>/g, "")).join("")));
    }
  }
  // Datums-Formate: Stil-IDs, deren Zahlformat ein Datum/Uhrzeit ist.
  const dateStyles = new Set<number>();
  const styles = files.get("xl/styles.xml")?.toString("utf8");
  if (styles) {
    const custom = new Map<number, string>();
    for (const m of styles.matchAll(/<numFmt [^>]*numFmtId="(\d+)"[^>]*formatCode="([^"]*)"/g)) custom.set(Number(m[1]), m[2]);
    const xfs = styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] || "";
    let i = 0;
    for (const m of xfs.matchAll(/<xf [^>]*?numFmtId="(\d+)"/g)) {
      const id = Number(m[1]);
      const code = custom.get(id) || "";
      if ((id >= 14 && id <= 22) || (id >= 45 && id <= 47) || /[dmyh]/i.test(code.replace(/"[^"]*"/g, ""))) dateStyles.add(i);
      i++;
    }
  }
  const sheetName =
    [...files.keys()].filter((k) => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort()[0] || "";
  const sheet = files.get(sheetName)?.toString("utf8");
  if (!sheet) throw new Error("Kein Tabellenblatt gefunden.");
  const rows: string[][] = [];
  for (const rm of sheet.match(/<row[^>]*>[\s\S]*?<\/row>|<row[^>]*\/>/g) || []) {
    const row: string[] = [];
    for (const cm of rm.matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const attrs = cm[1];
      const inner = cm[2] || "";
      const ref = attrs.match(/r="([A-Z]+\d+)"/)?.[1];
      const type = attrs.match(/t="(\w+)"/)?.[1];
      const style = Number(attrs.match(/s="(\d+)"/)?.[1] || -1);
      const v = inner.match(/<v>([\s\S]*?)<\/v>/)?.[1];
      let val = "";
      if (type === "s" && v !== undefined) val = shared[Number(v)] || "";
      else if (type === "inlineStr") val = xmlUnescape((inner.match(/<t[^>]*>([\s\S]*?)<\/t>/) || [])[1] || "");
      else if (v !== undefined) {
        val = xmlUnescape(v);
        const num = Number(val);
        if (dateStyles.has(style) && Number.isFinite(num)) {
          const { date, time } = excelSerial(num);
          val = num < 1 ? time : num % 1 === 0 ? date : `${date} ${time}`;
        }
      }
      const idx = ref ? colIndex(ref) : row.length;
      while (row.length < idx) row.push("");
      row[idx] = val;
    }
    rows.push(row);
  }
  return rows.filter((r) => r.some((v) => String(v).trim() !== ""));
}

/* ── ZIP/XLSX (schreiben, für Vorlagen) ────────────────────────────── */

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function zip(entries: { name: string; data: Buffer }[]): Buffer {
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, "utf8");
    const crc = crc32(e.data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(e.data.length, 18);
    local.writeUInt32LE(e.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, e.data);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(e.data.length, 20);
    central.writeUInt32LE(e.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += 30 + name.length + e.data.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const xmlEsc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function colName(i: number): string {
  let s = "";
  i += 1;
  while (i > 0) {
    const m = (i - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    i = Math.floor((i - 1) / 26);
  }
  return s;
}

/** Einfache XLSX-Datei (ein Blatt, alles als Text) aus Zeilen erzeugen. */
export function buildXlsx(rows: string[][], sheetTitle = "Daten"): Buffer {
  const sheetRows = rows
    .map(
      (r, ri) =>
        `<row r="${ri + 1}">${r
          .map((v, ci) => `<c r="${colName(ci)}${ri + 1}" t="inlineStr"${ri === 0 ? ' s="1"' : ""}><is><t xml:space="preserve">${xmlEsc(v)}</t></is></c>`)
          .join("")}</row>`,
    )
    .join("");
  const f = (s: string) => Buffer.from(s, "utf8");
  return zip([
    {
      name: "[Content_Types].xml",
      data: f(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      ),
    },
    {
      name: "_rels/.rels",
      data: f(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      ),
    },
    {
      name: "xl/workbook.xml",
      data: f(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="${xmlEsc(sheetTitle.slice(0, 31))}" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ),
    },
    {
      name: "xl/_rels/workbook.xml.rels",
      data: f(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
      ),
    },
    {
      name: "xl/styles.xml",
      data: f(
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="1"><fill><patternFill patternType="none"/></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf fontId="0"/><xf fontId="1" applyFont="1"/></cellXfs></styleSheet>',
      ),
    },
    {
      name: "xl/worksheets/sheet1.xml",
      data: f(
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`,
      ),
    },
  ]);
}

/* ── ICS (Kalender) ────────────────────────────────────────────────── */

export const ICS_HEADERS = ["Datum", "Start", "Ende", "Titel", "Ort", "Teilnehmer", "Beschreibung"];

function icsDate(value: string): { date: string; time: string } | null {
  const m = value.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})?(Z)?)?/);
  if (!m) return null;
  if (!m[4]) return { date: `${m[1]}-${m[2]}-${m[3]}`, time: "" };
  if (m[7]) {
    // UTC → Berliner Wandzeit
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]));
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false,
    }).formatToParts(d);
    const g = (t: string) => parts.find((p) => p.type === t)?.value || "";
    return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour") === "24" ? "00" : g("hour")}:${g("minute")}` };
  }
  return { date: `${m[1]}-${m[2]}-${m[3]}`, time: `${m[4]}:${m[5]}` };
}

const DAY_CODES = ["MO", "TU", "WE", "TH", "FR", "SA", "SU"];

function addDays(date: string, n: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}
function weekdayOf(date: string): number {
  const [y, m, d] = date.split("-").map(Number);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7; // 0 = Mo
}

/**
 * ICS → Tabelle (eine Zeile je Termin). Serien (RRULE FREQ=DAILY/WEEKLY
 * mit INTERVAL, BYDAY, COUNT, UNTIL) werden bis `horizonDays` nach heute
 * aufgefaltet — höchstens 2.000 Termine.
 */
export function parseIcs(text: string, horizonDays = 90): Table {
  const unfolded = text.replace(/\r?\n[ \t]/g, "");
  const rows: string[][] = [];
  const today = new Date().toISOString().slice(0, 10);
  const horizon = addDays(today, horizonDays);
  for (const block of unfolded.split("BEGIN:VEVENT").slice(1)) {
    const body = block.split("END:VEVENT")[0];
    const get = (key: string) => {
      const m = body.match(new RegExp(`^${key}(?:;[^:\\n]*)?:(.*)$`, "m"));
      return m ? m[1].trim().replace(/\\n/g, " ").replace(/\\,/g, ",").replace(/\\;/g, ";") : "";
    };
    const start = icsDate(get("DTSTART"));
    if (!start) continue;
    const end = icsDate(get("DTEND"));
    const attendees = [...body.matchAll(/^ATTENDEE[^:\n]*:(?:mailto:)?(.*)$/gim)].map((m) => m[1].trim()).join(", ");
    const base = [get("SUMMARY"), get("LOCATION"), attendees, get("DESCRIPTION").slice(0, 300)];
    const rrule = get("RRULE");
    if (!rrule) {
      rows.push([start.date, start.time, end?.time || "", ...base]);
      continue;
    }
    const rule = Object.fromEntries(rrule.split(";").map((p) => p.split("=")));
    const freq = rule.FREQ;
    const interval = Math.max(1, Number(rule.INTERVAL || 1));
    const count = rule.COUNT ? Number(rule.COUNT) : Infinity;
    const until = rule.UNTIL ? icsDate(rule.UNTIL)?.date || horizon : horizon;
    const last = until < horizon ? until : horizon;
    const byDay = rule.BYDAY
      ? String(rule.BYDAY).split(",").map((c: string) => DAY_CODES.indexOf(c.slice(-2))).filter((n: number) => n >= 0)
      : [weekdayOf(start.date)];
    if (freq !== "DAILY" && freq !== "WEEKLY") {
      rows.push([start.date, start.time, end?.time || "", ...base]);
      continue;
    }
    let made = 0;
    for (let day = start.date, i = 0; day <= last && made < count && rows.length < 2000; day = addDays(day, 1), i++) {
      const weekIndex = Math.floor((i + weekdayOf(start.date)) / 7);
      const hit =
        freq === "DAILY" ? i % interval === 0 : byDay.includes(weekdayOf(day)) && weekIndex % interval === 0;
      if (!hit) continue;
      made++;
      if (day >= today || day === start.date) rows.push([day, start.time, end?.time || "", ...base]);
    }
  }
  rows.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));
  return { headers: ICS_HEADERS, rows };
}

/* ── Einstieg ──────────────────────────────────────────────────────── */

/** Datei (Name + Bytes) → Tabelle mit Kopfzeile. */
export function readTable(fileName: string, buf: Buffer): Table {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".ics") || lower.endsWith(".ical") || decodeText(buf.subarray(0, 64)).includes("BEGIN:VCALENDAR")) {
    return parseIcs(decodeText(buf));
  }
  let raw: string[][];
  if (lower.endsWith(".xlsx") || (buf[0] === 0x50 && buf[1] === 0x4b)) raw = parseXlsx(buf);
  else if (lower.endsWith(".xls")) throw new Error("Bitte als .xlsx oder .csv speichern (das alte .xls-Format geht nicht).");
  else raw = parseCsv(decodeText(buf));
  if (!raw.length) throw new Error("Die Datei ist leer.");
  const width = Math.max(...raw.map((r) => r.length));
  const pad = (r: string[]) => [...r.map((v) => String(v ?? "").trim()), ...Array(width - r.length).fill("")];
  return { headers: pad(raw[0]), rows: raw.slice(1).map(pad) };
}
