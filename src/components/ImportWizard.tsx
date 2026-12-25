"use client";

/**
 * Daten übernehmen (13.12.2026, Umzug in einem Wurf: 15.12.2026) —
 * Alles auf einmal hineinwerfen: Screenshots, Fotos, PDF, Excel, CSV,
 * Kalender oder kopierter Text. Bilder und Text liest der Server in
 * Tabellen (action „read"), Dateien wie bisher („analyze"). Daraus wird
 * eine Reihe geprüfter Listen: Team zuerst, dann Objekte, dann Pläne.
 * Was fehlt (E-Mail, PLZ, unbekannte Namen), wird direkt in der Vorschau
 * ergänzt. Der alte Weg je Liste bleibt darunter:
 * Art wählen → Datei (CSV/XLSX/ICS) oder Kalender-Adresse → Spalten
 * zuordnen → Prüfung mit zeilengenauen Fehlern und Duplikaten →
 * Einwilligung → Übernahme in Abschnitten → Bericht mit Protokoll,
 * Rückgängig und Einladen. Der Server prüft jeden Abschnitt selbst
 * (/api/admin/import); hier wird nur angezeigt und entschieden.
 * Importierte Mitarbeiter werden NICHT automatisch eingeladen.
 */
import LeadHeading from "./LeadHeading";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { IrisLoop } from "./IrisMoments";
import { WordLoader } from "./Logo";
import Sheet from "./Sheet";

type Kind = "employees" | "customers" | "sites" | "schedule" | "tasks" | "times";
type Field = { key: string; label: string; required: boolean };
type Source = { id: string; label: string; status: "bereit" | "braucht-zugang"; data: string; how: string; missing?: string; way: string };
type Batch = {
  id: string;
  kind: Kind;
  fileName: string;
  createdAt: string;
  createdByName: string;
  finishedAt?: string;
  counts: { created: number; updated: number; skipped: number; failed: number };
  undoneAt?: string;
  undoNote?: string;
};
/** Eine gelesene Liste, die auf Prüfung wartet. */
type Table = { kind: Kind; name: string; headers: string[]; rows: string[][]; preset: string; mapping: Record<string, number | null> };
type Pending = { email: string; name: string; batchId: string };
type Overview = {
  batches: Batch[];
  sources: Source[];
  presets: { id: string; label: string; note: string }[];
  kinds: { kind: Kind; label: string; fields: Field[] }[];
  pendingInvites: Pending[];
  team: { email: string; name: string }[];
  /** Bilder, PDF und Text lesen: braucht einen KI-Schlüssel. */
  read?: { available: boolean; left: number };
};
type Check = {
  row: number;
  values: Record<string, string>;
  errors: string[];
  warnings: string[];
  duplicate?: { label: string; inFile?: boolean; allowNew: boolean };
};
type Decision = "skip" | "update" | "new";
type View = "start" | "read" | "file" | "map" | "check" | "run" | "done";

const ICON: Record<Kind, string> = {
  employees: "/icons3d/team.png",
  customers: "/icons3d/vertrag.png",
  sites: "/icons3d/home.png",
  schedule: "/icons3d/kalender.png",
  tasks: "/icons3d/aufgaben.png",
  times: "/icons3d/sanduhr.png",
};
const SENTENCE: Record<Kind, string> = {
  employees: "Name, E-Mail, Telefon, Stunden. Niemand wird eingeladen, bevor du es willst.",
  customers: "Firmen und Ansprechpartner deiner Auftraggeber.",
  sites: "Adresse, Bereiche und Checklisten deiner Objekte.",
  schedule: "Einsätze mit Datum, Zeit, Person und Objekt — auch aus deinem Kalender.",
  tasks: "Wiederkehrende Leistungen je Objekt und Wochentag.",
  times: "Frühere Arbeitszeiten als Archiv. Sie werden nie automatisch freigegeben.",
};
const PERSON_KINDS: Kind[] = ["schedule", "tasks", "times"];

const primary =
  "inline-flex h-11 items-center justify-center rounded-full bg-ink px-5 text-[15px] font-semibold text-paper transition active:scale-[0.98] disabled:opacity-40";
const secondary =
  "inline-flex h-10 items-center justify-center rounded-full bg-fill px-4 text-[14.5px] font-semibold text-ink transition hover:bg-line/70 active:scale-[0.98]";
const tile = "rounded-[22px] im-tile";

async function post<T>(body: unknown): Promise<{ ok: boolean; data: T & { error?: string } }> {
  try {
    const res = await fetch("/api/admin/import", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await res.json().catch(() => ({}))) as T & { error?: string };
    return { ok: res.ok, data };
  } catch {
    return { ok: false, data: { error: "Keine Verbindung — bitte gleich noch einmal." } as T & { error?: string } };
  }
}

function readBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result || ""));
    r.onerror = () => reject(new Error("Die Datei ließ sich nicht lesen."));
    r.readAsDataURL(file);
  });
}

const KIND_SEQ: Kind[] = ["employees", "customers", "sites", "schedule", "tasks", "times"];
const isImage = (f: File) => f.type.startsWith("image/") || /\.(png|jpe?g|webp|heic|heif)$/i.test(f.name);
const isPdf = (f: File) => f.type === "application/pdf" || /\.pdf$/i.test(f.name);

/** Bild auf höchstens 1800 px verkleinern und als JPEG ohne Vorspann liefern. */
async function shrink(file: File): Promise<{ data: string; preview: string }> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 1800 / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    const g = c.getContext("2d");
    if (!g) throw new Error("canvas");
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    const full = c.toDataURL("image/jpeg", 0.84);
    return { data: full.slice(full.indexOf(",") + 1), preview: full };
  } catch {
    throw new Error(`„${file.name}“ ließ sich nicht öffnen. Am besten als JPEG oder PNG schicken.`);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      aria-label="Einen Schritt zurück"
      className="grid h-10 w-10 place-items-center rounded-full bg-fill text-ink transition hover:bg-line/70 active:scale-95"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M15 18l-6-6 6-6" />
      </svg>
    </button>
  );
}

function Count({ n, word, tone }: { n: number; word: string; tone: "ok" | "warn" | "bad" | "plain" }) {
  const color = tone === "ok" ? "text-live" : tone === "bad" ? "text-danger" : tone === "warn" ? "text-[#1f59b7]" : "text-ink";
  return (
    <div className={`${tile} flex-1 px-4 py-3.5`}>
      <div className={`text-[26px] font-bold leading-none tracking-tight ${color}`}>{n}</div>
      <div className="mt-1.5 whitespace-nowrap text-[14.5px] font-semibold text-ink">{word}</div>
    </div>
  );
}

export default function ImportWizard({ open, onClose, startKind, source = "", files }: { open: boolean; onClose: () => void; startKind?: Kind; source?: string; /** Schon gewählte Dateien (aus Nello): sofort lesen. */ files?: File[] }) {
  const [ov, setOv] = useState<Overview | null>(null);
  const [view, setView] = useState<View>("start");
  const [kind, setKind] = useState<Kind>("employees");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [icsUrl, setIcsUrl] = useState("");
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: string[][]; preset: string } | null>(null);
  const [mapping, setMapping] = useState<Record<string, number | null>>({});
  const [fallbackPerson, setFallbackPerson] = useState("");
  const [checks, setChecks] = useState<Check[]>([]);
  const [decisions, setDecisions] = useState<Record<number, Decision>>({});
  const [defaultDecision, setDefaultDecision] = useState<Decision>("skip");
  const [consent, setConsent] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [result, setResult] = useState<{ batchId: string; counts: Batch["counts"] } | null>(null);
  const [showSources, setShowSources] = useState(false);
  const [undoAsk, setUndoAsk] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [queue, setQueue] = useState<Table[]>([]);
  const [reading, setReading] = useState<{ at: number; of: number; previews: string[] }>({ at: 0, of: 0, previews: [] });
  const [pasteText, setPasteText] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  /** Ergänzungen in der Vorschau: je Zeile und Feld, dazu Namen → E-Mail. */
  const [fixes, setFixes] = useState<Record<number, Record<string, string>>>({});
  const [who, setWho] = useState<Record<string, string>>({});
  const run = useRef(0);
  const [invited, setInvited] = useState<Record<string, "busy" | "ok" | "fail">>({});

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/import").catch(() => null);
    if (!res || !res.ok) {
      setError("Die Übernahme ist nur für Admins da.");
      return;
    }
    setOv((await res.json()) as Overview);
  }, []);

  useEffect(() => {
    if (!open) return;
    setView(startKind ? "file" : "start");
    if (startKind) setKind(startKind);
    setError("");
    setNote("");
    setFile(null);
    setResult(null);
    setConsent(false);
    setQueue([]);
    setPasteText(null);
    setFixes({});
    setWho({});
    void load();
    const live = run;
    return () => {
      live.current += 1;
    };
  }, [open, startKind, load]);

  const fields = useMemo(() => ov?.kinds.find((k) => k.kind === kind)?.fields || [], [ov, kind]);
  const kindLabel = ov?.kinds.find((k) => k.kind === kind)?.label || "";
  const preset = ov?.presets.find((p) => p.id === file?.preset);
  const missing = fields.filter((f) => {
    if (!f.required) return false;
    if (kind === "employees" && f.key === "name" && mapping.firstName != null && mapping.lastName != null) return false;
    if (f.key === "employee" && PERSON_KINDS.includes(kind) && fallbackPerson) return false;
    return mapping[f.key] == null;
  });

  /** Zeilen ohne Person bekommen die gewählte Person — Spalte notfalls ergänzen. */
  const prepared = useMemo(() => {
    if (!file) return { rows: [] as string[][], mapping };
    if (!fallbackPerson || !PERSON_KINDS.includes(kind)) return { rows: file.rows, mapping };
    const col = mapping.employee;
    if (col != null) {
      return { rows: file.rows.map((r) => r.map((c, i) => (i === col && !c.trim() ? fallbackPerson : c))), mapping };
    }
    const width = file.headers.length;
    return { rows: file.rows.map((r) => [...r, ...Array(Math.max(0, width - r.length)).fill(""), fallbackPerson]), mapping: { ...mapping, employee: width } };
  }, [file, mapping, fallbackPerson, kind]);

  async function analyze(payload: { fileName: string; data?: string; icsUrl?: string }) {
    setBusy(true);
    setError("");
    const r = await post<{ headers: string[]; rows: string[][]; kind: Kind; preset: string; mapping: Record<string, number | null>; fileName: string }>({
      action: "analyze",
      kind,
      ...payload,
    });
    setBusy(false);
    if (!r.ok) {
      setError(r.data.error || "Die Datei ließ sich nicht lesen.");
      return;
    }
    setFile({ name: r.data.fileName, headers: r.data.headers, rows: r.data.rows, preset: r.data.preset });
    setMapping(r.data.mapping);
    setView("map");
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    if (f.size > 10 * 1024 * 1024) {
      setError("Die Datei ist größer als 10 MB — bitte aufteilen.");
      return;
    }
    try {
      await analyze({ fileName: f.name, data: await readBase64(f) });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Die Datei ließ sich nicht lesen.");
    }
  }

  async function runCheck(k: Kind = kind, m = prepared.mapping, rows = prepared.rows) {
    setBusy(true);
    setError("");
    const r = await post<{ checks: Check[] }>({ action: "check", kind: k, mapping: m, rows });
    setBusy(false);
    if (!r.ok) {
      setError(r.data.error || "Die Prüfung hat nicht geklappt.");
      return false;
    }
    setChecks(r.data.checks);
    setDecisions({});
    setFixes({});
    setWho({});
    setView("check");
    return true;
  }

  /** Nächste gelesene Liste öffnen: direkt in die Vorschau, wenn alle Pflicht-Spalten da sind. */
  async function openTable(t: Table, rest: Table[]) {
    setQueue(rest);
    setKind(t.kind);
    setFallbackPerson("");
    setFile({ name: t.name, headers: t.headers, rows: t.rows, preset: t.preset });
    setMapping(t.mapping);
    setResult(null);
    setDefaultDecision("skip");
    const need = (ov?.kinds.find((k) => k.kind === t.kind)?.fields || []).filter(
      (f) => f.required && t.mapping[f.key] == null && !(t.kind === "employees" && f.key === "name" && t.mapping.firstName != null && t.mapping.lastName != null),
    );
    if (need.length || !(await runCheck(t.kind, t.mapping, t.rows))) setView("map");
  }

  /** Alles auf einmal: Bilder, PDF und Text liest die KI, Tabellen liest der Datei-Weg. */
  async function intake(files: File[], text = "") {
    if (!files.length && !text.trim()) return;
    const mine = ++run.current;
    const alive = () => run.current === mine;
    setError("");
    setNote("");
    setResult(null);
    setPasteText(null);
    setReading({ at: 1, of: files.length || 1, previews: [] });
    setView("read");
    const found: Table[] = [];
    const problems: string[] = [];
    let cut = false;
    const add = (t: Table) => {
      // Mehrere Bilder derselben Art werden eine Liste, gleiche Zeilen nur einmal.
      const same = found.find((x) => x.kind === t.kind && x.preset === "bild" && t.preset === "bild");
      if (!same) {
        found.push(t);
        return;
      }
      const have = new Set(same.rows.map((x) => x.join("|").toLowerCase()));
      for (const row of t.rows) if (!have.has(row.join("|").toLowerCase())) same.rows.push(row);
    };
    const read = async (payload: Record<string, unknown>, name: string) => {
      const r = await post<{ tables: { kind: Kind; headers: string[]; rows: string[][]; mapping: Record<string, number | null> }[]; complete: boolean }>({
        action: "read",
        source: source || undefined,
        ...payload,
      });
      if (!r.ok) {
        problems.push(r.data.error || `„${name}“ ließ sich nicht lesen.`);
        return;
      }
      if (!r.data.tables.length) problems.push(`In „${name}“ stehen keine Namen, Orte oder Zeiten, die sich übernehmen lassen.`);
      if (!r.data.complete) cut = true;
      for (const t of r.data.tables) add({ kind: t.kind, name, headers: t.headers, rows: t.rows, preset: "bild", mapping: t.mapping });
    };
    if (text.trim()) await read({ text }, "Eingefügter Text");
    for (let i = 0; i < files.length && alive(); i++) {
      const f = files[i];
      setReading((s) => ({ ...s, at: i + 1 }));
      try {
        if (isImage(f)) {
          const { data, preview } = await shrink(f);
          if (!alive()) return;
          setReading((s) => ({ ...s, previews: [...s.previews, preview].slice(-3) }));
          await read({ images: [{ mediaType: "image/jpeg", data }] }, f.name);
        } else if (isPdf(f)) {
          if (f.size > 2.9 * 1024 * 1024) throw new Error(`„${f.name}“ ist zu groß. Bis 3 MB geht es, oder du schickst Screenshots der Seiten.`);
          const full = await readBase64(f);
          await read({ images: [{ mediaType: "application/pdf", data: full.slice(full.indexOf(",") + 1) }] }, f.name);
        } else {
          if (f.size > 10 * 1024 * 1024) throw new Error(`„${f.name}“ ist größer als 10 MB — bitte aufteilen.`);
          const r = await post<{ headers: string[]; rows: string[][]; kind: Kind; preset: string; mapping: Record<string, number | null>; fileName: string }>({
            action: "analyze",
            fileName: f.name,
            data: await readBase64(f),
          });
          if (!r.ok) throw new Error(r.data.error || `„${f.name}“ ließ sich nicht lesen.`);
          add({ kind: r.data.kind, name: r.data.fileName, headers: r.data.headers, rows: r.data.rows, preset: r.data.preset, mapping: r.data.mapping });
        }
      } catch (e) {
        problems.push(e instanceof Error ? e.message : `„${f.name}“ ließ sich nicht lesen.`);
      }
    }
    if (!alive()) return;
    if (!found.length) {
      setError(problems[0] || "Darin habe ich nichts zum Übernehmen gefunden.");
      setView("start");
      return;
    }
    found.sort((a, b) => KIND_SEQ.indexOf(a.kind) - KIND_SEQ.indexOf(b.kind));
    const hints = [...new Set(problems)];
    if (cut) hints.unshift("Eine Vorlage war sehr voll. Schau, ob alles dabei ist, und schick den Rest als eigenen Ausschnitt.");
    setNote(hints.slice(0, 2).join(" "));
    await openTable(found[0], found.slice(1));
  }

  const taken = useRef<File[] | null>(null);
  useEffect(() => {
    if (!open) {
      taken.current = null;
      return;
    }
    if (!files?.length || taken.current === files) return;
    taken.current = files;
    void intake(files);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, files]);

  /** Ergänzte Felder und zugeordnete Namen übernehmen, dann neu prüfen. */
  async function applyFixes() {
    if (!file) return;
    const fresh = Object.entries(who).filter(([, v]) => v.trim());
    const bad = fresh.find(([, v]) => !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim()));
    if (bad) {
      setError(`Die E-Mail für ${bad[0]} stimmt noch nicht.`);
      return;
    }
    const known = new Set((ov?.team || []).map((p) => p.email.toLowerCase()));
    const create = fresh.filter(([, v]) => !known.has(v.trim().toLowerCase()));
    if (create.length && !consent) {
      setError("Für neue Personen brauche ich erst unten dein Häkchen, dass du die Daten übertragen darfst.");
      return;
    }
    setBusy(true);
    if (create.length) {
      const r = await post<{ batch?: { counts: Batch["counts"] } }>({
        action: "run",
        kind: "employees",
        mapping: { name: 0, email: 1 },
        rows: create.map(([n, v]) => [n, v.trim().toLowerCase()]),
        offset: 0,
        fileName: "Aus der Vorschau ergänzt",
        source: "bild",
        rowsTotal: create.length,
        consent: true,
        final: true,
      });
      if (!r.ok) {
        setBusy(false);
        setError(r.data.error || "Die Personen ließen sich nicht anlegen.");
        return;
      }
      void load();
    }
    const headers = [...file.headers];
    const m: Record<string, number | null> = { ...prepared.mapping };
    const rows = prepared.rows.map((r) => [...r]);
    const put = (i: number, key: string, value: string) => {
      let col = m[key];
      if (col == null) {
        col = Math.max(headers.length, ...rows.map((r) => r.length));
        headers[col] = key;
        m[key] = col;
      }
      while (rows[i].length <= col) rows[i].push("");
      rows[i][col] = value;
    };
    const mails = new Map(fresh.map(([n, v]) => [n.trim().toLowerCase(), v.trim().toLowerCase()]));
    const emp = m.employee;
    if (emp != null && mails.size) rows.forEach((r, i) => {
      const hit = mails.get((r[emp] || "").trim().toLowerCase());
      if (hit) put(i, "employee", hit);
    });
    for (const [i, vals] of Object.entries(fixes)) for (const [key, value] of Object.entries(vals)) put(Number(i), key, value.trim());
    for (let i = 0; i < headers.length; i++) headers[i] = headers[i] ?? "";
    setFallbackPerson("");
    setFile({ ...file, headers, rows });
    setMapping(m);
    await runCheck(kind, m, rows);
  }

  async function runImport() {
    if (!file) return;
    setView("run");
    setError("");
    const total = prepared.rows.length;
    setProgress({ done: 0, total });
    let batchId: string | undefined;
    let counts: Batch["counts"] | undefined;
    for (let i = 0; i < total; i += 250) {
      const final = i + 250 >= total;
      const r = await post<{ batchId: string; batch?: { counts: Batch["counts"] } }>({
        action: "run",
        kind,
        mapping: prepared.mapping,
        rows: prepared.rows.slice(i, i + 250),
        offset: i,
        batchId,
        fileName: file.name,
        source: file.preset,
        decisions,
        defaultDecision,
        rowsTotal: total,
        consent: true,
        final,
      });
      if (!r.ok) {
        setError(`${r.data.error || "Abbruch"} — bis Zeile ${i + 1} ist alles gespeichert und lässt sich rückgängig machen.`);
        if (batchId) setResult({ batchId, counts: counts || { created: 0, updated: 0, skipped: 0, failed: 0 } });
        setView("done");
        void load();
        return;
      }
      batchId = r.data.batchId;
      counts = r.data.batch?.counts;
      setProgress({ done: Math.min(total, i + 250), total });
    }
    setResult({ batchId: batchId!, counts: counts || { created: 0, updated: 0, skipped: 0, failed: 0 } });
    setView("done");
    setNote("");
    void load();
  }

  async function undo(batchId: string) {
    setBusy(true);
    const r = await post<{ removed: number; kept: string[] }>({ action: "undo", batchId });
    setBusy(false);
    setUndoAsk(null);
    if (!r.ok) {
      setError(r.data.error || "Rückgängig hat nicht geklappt.");
      return;
    }
    setNote(
      `${r.data.removed} ${r.data.removed === 1 ? "Eintrag" : "Einträge"} entfernt.` +
        (r.data.kept.length ? ` Geblieben: ${r.data.kept.slice(0, 4).join(", ")}${r.data.kept.length > 4 ? " …" : ""}.` : "") +
        " Aktualisierte Einträge behalten ihren neuen Stand.",
    );
    if (result?.batchId === batchId) setResult(null);
    void load();
  }

  async function invite(email: string) {
    setInvited((m) => ({ ...m, [email]: "busy" }));
    const res = await fetch("/api/admin/members", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "resetAccess", email }),
    }).catch(() => null);
    setInvited((m) => ({ ...m, [email]: res && res.ok ? "ok" : "fail" }));
  }

  const errorRows = checks.filter((c) => c.errors.length);
  /** Namen, die im Team fehlen: einmal fragen statt in jeder Zeile. */
  const strangers = [...new Set(errorRows.filter((c) => c.errors.some((e) => e.startsWith("Mitarbeiter „"))).map((c) => c.values.employee.trim()))];
  const openErrors = errorRows.filter((c) => c.errors.some((e) => !e.startsWith("Mitarbeiter „")));
  const hasFixes = Object.values(fixes).some((v) => Object.keys(v).length) || Object.values(who).some((v) => v.trim());
  /** Welche Felder eine Fehler-Zeile zum Ausfüllen zeigt. */
  const fixFields = (c: Check) => {
    const text = c.errors.join(" ");
    const byName = fields.filter((f) => text.includes(f.label.split(" ")[0]) || (f.key === "weekdays" && text.includes("Wochentage")) || (f.key === "time" && text.includes("Uhrzeit")));
    const list = byName.length ? byName : fields.filter((f) => f.required);
    return list.filter((f) => !(f.key === "employee" && strangers.includes((c.values.employee || "").trim()))).slice(0, 4);
  };
  const rowTitle = (c: Check) => {
    const v = c.values;
    const planned = kind === "schedule" || kind === "times";
    const mail = (v.email || v.employee || "").toLowerCase();
    const person = (ov?.team || []).find((p) => p.email === mail)?.name || v.employee;
    const day = /^\d{4}-\d{2}-\d{2}$/.test(v.date || "")
      ? new Date(`${v.date}T12:00:00`).toLocaleDateString("de-DE", { weekday: "short", day: "numeric", month: "numeric" })
      : v.date;
    if (planned) {
      const span = [v.start, v.end].filter(Boolean).join("–");
      return [person, [day, span].filter(Boolean).join(" "), v.site].filter(Boolean).join(", ") || `Zeile ${c.row}`;
    }
    return [v.name || v.title || [v.firstName, v.lastName].filter(Boolean).join(" ") || person, v.site || v.city]
      .filter(Boolean)
      .join(", ") || `Zeile ${c.row}`;
  };
  const nextTable = queue[0];
  const labelOf = (k: Kind) => ov?.kinds.find((x) => x.kind === k)?.label || "";

  // Desktop: Screenshot kopieren und mit Strg/Cmd + V direkt einfügen.
  const intakeRef = useRef(intake);
  intakeRef.current = intake;
  useEffect(() => {
    if (!open || view !== "start") return;
    const on = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files || [])];
      if (!files.length) return;
      e.preventDefault();
      void intakeRef.current(files);
    };
    window.addEventListener("paste", on);
    return () => window.removeEventListener("paste", on);
  }, [open, view]);
  const dupRows = checks.filter((c) => !c.errors.length && c.duplicate);
  const okRows = checks.length - errorRows.length - dupRows.length;
  const pending = (ov?.pendingInvites || []).filter((p) => invited[p.email] !== "ok");
  const pendingOfResult = result ? pending.filter((p) => p.batchId === result.batchId) : [];

  const header = (title: string, back?: () => void) => (
    <div className="flex items-center gap-3">
      {back && <BackButton onClick={back} />}
      <h2 className="min-w-0 flex-1 text-[24px] font-bold leading-tight tracking-[-0.02em]">{title}</h2>
    </div>
  );

  return (
    <Sheet open={open} onClose={onClose} label="Daten übernehmen" size="lg">
      <div className="pb-6 pt-1">
        {error && view !== "run" && (
          <p role="alert" className="mb-4 rounded-2xl bg-danger/10 px-4 py-3 text-[15px] font-semibold text-danger">
            {error}
          </p>
        )}
        {note && view === "start" && (
          <p className="mb-4 rounded-2xl bg-live/10 px-4 py-3 text-[15px] font-semibold text-live">{note}</p>
        )}

        {view === "start" && (
          <div className="animate-rise">
            {/* „fett + grau im selben Satz" statt kleiner Unterzeile; bricht
                vor dem runden X um (Stefan, 13.12.2026). */}
            <LeadHeading
              as="h2"
              className="pr-12"
              strong={source ? `Alles aus ${source} mitnehmen.` : "Daten übernehmen."}
              soft={ov?.read?.available === false ? "Excel, CSV oder Kalender reichen." : "Screenshots reichen, geprüft wird vor dem Speichern."}
            />
            {!ov && !error && (
              <div className="grid place-items-center py-14">
                <WordLoader />
              </div>
            )}
            {ov && (
              <>
                <label
                  className={`im-drop ${drag ? "is-over" : ""} mt-6`}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDrag(true);
                  }}
                  onDragLeave={() => setDrag(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDrag(false);
                    void intake([...e.dataTransfer.files]);
                  }}
                >
                  <span className="im-fan" aria-hidden>
                    {["dokumente", "kalender", "team"].map((n) => (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img key={n} src={`/icons3d/${n}.png`} alt="" />
                    ))}
                  </span>
                  <span className="im-drop-t">{drag ? "Loslassen" : "Alles hier hinein"}</span>
                  <span className="im-drop-d">
                    {ov.read?.available === false ? "Excel, CSV oder Kalender-Datei" : "Screenshots, Fotos, PDF, Excel, CSV oder Kalender. Einfügen geht auch."}
                  </span>
                  <input
                    type="file"
                    multiple
                    className="sr-only"
                    accept={`${ov.read?.available === false ? "" : "image/*,application/pdf,.pdf,"}.csv,.txt,.tsv,.xlsx,.ics,text/csv,text/calendar,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`}
                    onChange={(e) => {
                      const files = [...(e.target.files || [])];
                      e.target.value = "";
                      void intake(files);
                    }}
                  />
                </label>
                {ov.read?.available === false ? (
                  <p className="mt-3 text-[15px] font-semibold text-soft">Screenshots gehen, sobald unter Konnektoren ein KI-Schlüssel hinterlegt ist.</p>
                ) : pasteText === null ? (
                  <button className={`${secondary} mt-3`} onClick={() => setPasteText("")}>
                    Text einfügen
                  </button>
                ) : (
                  <form
                    className="mt-3"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void intake([], pasteText);
                    }}
                  >
                    <textarea
                      value={pasteText}
                      onChange={(e) => setPasteText(e.target.value)}
                      autoFocus
                      rows={6}
                      maxLength={20000}
                      aria-label="Text zum Übernehmen"
                      placeholder={"Zum Beispiel aus WhatsApp oder einer Mail:\nKerstin Mo–Fr 6 bis 9:30, Praxis Dr. Sommer"}
                      className="w-full resize-none rounded-[22px] bg-fill px-4 py-3.5 text-[16px] font-medium outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/50"
                    />
                    {pasteText.trim() && (
                      <button className={`${primary} mt-2`}>Text lesen</button>
                    )}
                  </form>
                )}

                {pending.length > 0 && (
                  <div className={`${tile} mt-5 flex items-center gap-3 px-4 py-3.5`}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={ICON.employees} alt="" aria-hidden className="h-9 w-9 object-contain" />
                    <p className="min-w-0 flex-1 text-[15.5px] font-semibold">
                      {pending.length} importiert, noch nicht eingeladen
                    </p>
                    <button
                      className={secondary}
                      onClick={() => {
                        setResult(null);
                        setView("done");
                      }}
                    >
                      Ansehen
                    </button>
                  </div>
                )}
                <h3 className="mt-8 text-[18px] font-bold tracking-tight">Oder Liste für Liste</h3>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {ov.kinds.map((k) => (
                    <button
                      key={k.kind}
                      onClick={() => {
                        setKind(k.kind);
                        setFile(null);
                        setFallbackPerson("");
                        setError("");
                        setView("file");
                      }}
                      className={`${tile} flex flex-col items-start gap-3 px-4 py-4 text-left transition active:scale-[0.98]`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={ICON[k.kind]} alt="" aria-hidden className="h-10 w-10 object-contain" />
                      <span className="text-[16px] font-bold tracking-tight">{k.label}</span>
                    </button>
                  ))}
                </div>

                <button className={`${secondary} mt-5`} onClick={() => setShowSources((v) => !v)} aria-expanded={showSources}>
                  {showSources ? "Quellen ausblenden" : "Welche Programme gehen?"}
                </button>
                {showSources && (
                  <ul className="mt-3 flex flex-col gap-2">
                    {ov.sources.map((s) => (
                      <li key={s.id} className={`${tile} px-4 py-3.5`}>
                        <div className="flex items-center gap-2.5">
                          <span
                            aria-hidden
                            className={`h-2.5 w-2.5 shrink-0 rounded-full ${s.status === "bereit" ? "bg-live" : "border-2 border-ink/40"}`}
                          />
                          <span className="text-[16px] font-bold">{s.label}</span>
                        </div>
                        <p className="mt-1 text-[15px] font-medium leading-snug text-ink/85">{s.how}</p>
                        {s.missing && (
                          <p className="mt-1 text-[15px] font-medium leading-snug text-ink/85">
                            Direkte Verbindung noch nicht möglich — dafür fehlt: {s.missing}.
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                )}

                {ov.batches.length > 0 && (
                  <>
                    <h3 className="mt-8 text-[18px] font-bold tracking-tight">Bisherige Übernahmen</h3>
                    <ul className="mt-3 flex flex-col gap-2">
                      {ov.batches.slice(0, 8).map((b) => (
                        <li key={b.id} className={`${tile} flex flex-wrap items-center gap-3 px-4 py-3.5`}>
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={ICON[b.kind]} alt="" aria-hidden className="h-8 w-8 object-contain" />
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-[15.5px] font-semibold">{b.fileName}</p>
                            <p className="text-[14.5px] font-medium text-ink/80">
                              {new Date(b.createdAt).toLocaleDateString("de-DE", { day: "numeric", month: "short" })},{" "}
                              {b.undoneAt ? "rückgängig gemacht" : `${b.counts.created} neu, ${b.counts.updated} aktualisiert`}
                            </p>
                          </div>
                          {!b.undoneAt && b.finishedAt && (
                            undoAsk === b.id ? (
                              <div className="flex gap-2">
                                <button className={secondary} onClick={() => setUndoAsk(null)}>
                                  Behalten
                                </button>
                                <button className="inline-flex h-10 items-center rounded-full bg-danger px-4 text-[14.5px] font-semibold text-white" disabled={busy} onClick={() => void undo(b.id)}>
                                  Entfernen
                                </button>
                              </div>
                            ) : (
                              <button className={secondary} onClick={() => setUndoAsk(b.id)}>
                                Rückgängig
                              </button>
                            )
                          )}
                        </li>
                      ))}
                    </ul>
                  </>
                )}
              </>
            )}
          </div>
        )}

        {view === "read" && (
          <div className="im-read" role="status" aria-live="polite">
            <div className="im-shots" aria-hidden>
              {reading.previews.length === 0 ? (
                <IrisLoop size={72} />
              ) : (
                reading.previews.map((p, i) => (
                  <span key={p.slice(-40)} className="im-shot" style={{ ["--r" as string]: `${(i - (reading.previews.length - 1) / 2) * 7}deg`, ["--x" as string]: `${(i - (reading.previews.length - 1) / 2) * 54}px` }}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p} alt="" />
                    {i === reading.previews.length - 1 && <i />}
                  </span>
                ))
              )}
            </div>
            <LeadHeading
              as="h2"
              className="text-center"
              strong="Stundello liest."
              soft={reading.of > 1 ? `${reading.at} von ${reading.of}` : "Das dauert ein paar Sekunden."}
            />
          </div>
        )}

        {view === "file" && (
          <div className="animate-rise">
            {header(kindLabel || "Datei", () => setView("start"))}
            <p className="mt-2 text-[16px] font-medium leading-snug text-ink/80">{SENTENCE[kind]}</p>
            <label
              className={`${tile} mt-5 flex cursor-pointer flex-col items-center gap-3 px-5 py-9 text-center transition active:scale-[0.99]`}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                void onFile(e.dataTransfer.files?.[0]);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/icons3d/dokumente.png" alt="" aria-hidden className="h-12 w-12 object-contain" />
              <span className="text-[17px] font-bold">{busy ? "Wird gelesen …" : "Datei wählen"}</span>
              <span className="text-[15px] font-medium text-ink/80">Excel, CSV oder Kalender (.ics), bis 10 MB</span>
              <input
                type="file"
                className="sr-only"
                accept=".csv,.txt,.tsv,.xlsx,.ics,text/csv,text/calendar,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                disabled={busy}
                onChange={(e) => void onFile(e.target.files?.[0])}
              />
            </label>
            {kind === "schedule" && (
              <form
                className="mt-4 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (icsUrl.trim()) void analyze({ fileName: "Kalender", icsUrl: icsUrl.trim() });
                }}
              >
                <input
                  value={icsUrl}
                  onChange={(e) => setIcsUrl(e.target.value)}
                  placeholder="Oder Kalender-Adresse (iCal) einfügen"
                  aria-label="Kalender-Adresse"
                  inputMode="url"
                  className="h-11 min-w-0 flex-1 rounded-full bg-fill px-4 text-[15px] outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/50"
                />
                <button className={secondary} disabled={!icsUrl.trim() || busy}>
                  Laden
                </button>
              </form>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-2">
              <span className="mr-1 text-[15px] font-semibold">Vorlage:</span>
              <a className={secondary} href={`/api/admin/import?template=${kind}&format=xlsx`}>
                Excel
              </a>
              <a className={secondary} href={`/api/admin/import?template=${kind}`}>
                CSV
              </a>
            </div>
          </div>
        )}

        {view === "map" && file && (
          <div className="animate-rise">
            {header("Spalten zuordnen", () => setView("file"))}
            <p className="mt-2 text-[16px] font-medium leading-snug text-ink/80">
              {file.rows.length} {file.rows.length === 1 ? "Zeile" : "Zeilen"} aus „{file.name}“.
              {preset && preset.id !== "excel" ? ` Erkannt: ${preset.label}. ${preset.note}` : ""}
            </p>
            <ul className="mt-5 flex flex-col gap-2">
              {fields.map((f) => {
                const sample = mapping[f.key] != null ? file.rows.find((r) => r[mapping[f.key]!]?.trim())?.[mapping[f.key]!] : "";
                return (
                  <li key={f.key} className={`${tile} flex flex-wrap items-center gap-3 px-4 py-3`}>
                    <div className="min-w-[9rem] flex-1">
                      <p className="text-[15.5px] font-semibold">
                        {f.label}
                        {f.required && <span className="text-danger"> *</span>}
                      </p>
                      {sample && <p className="truncate text-[14.5px] font-medium text-ink/75">z. B. {sample}</p>}
                    </div>
                    <select
                      value={mapping[f.key] ?? ""}
                      onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value === "" ? null : Number(e.target.value) }))}
                      aria-label={`Spalte für ${f.label}`}
                      className="h-10 max-w-[14rem] rounded-full im-field px-3 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-primary/50"
                    >
                      <option value="">Nicht übernehmen</option>
                      {file.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || `Spalte ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  </li>
                );
              })}
            </ul>
            {PERSON_KINDS.includes(kind) && (ov?.team.length || 0) > 0 && (
              <div className={`${tile} mt-3 flex flex-wrap items-center gap-3 px-4 py-3`}>
                <p className="min-w-[9rem] flex-1 text-[15.5px] font-semibold">Zeilen ohne Person gehören zu</p>
                <select
                  value={fallbackPerson}
                  onChange={(e) => setFallbackPerson(e.target.value)}
                  aria-label="Person für Zeilen ohne Person"
                  className="h-10 max-w-[14rem] rounded-full im-field px-3 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-primary/50"
                >
                  <option value="">niemandem</option>
                  {ov!.team.map((p) => (
                    <option key={p.email} value={p.email}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
            {missing.length > 0 && (
              <p className="mt-4 text-[15px] font-semibold text-danger">Noch zuordnen: {missing.map((m) => m.label).join(", ")}</p>
            )}
            <div className="mt-6 flex justify-end">
              <button className={primary} disabled={busy || missing.length > 0} onClick={() => void runCheck()}>
                {busy ? "Wird geprüft …" : "Prüfen"}
              </button>
            </div>
          </div>
        )}

        {view === "check" && (
          <div className="animate-rise">
            {header(checks.length === 1 ? `1 Eintrag, ${kindLabel}` : `${checks.length} ${kindLabel}`, () => setView("map"))}
            {note && <p className="mt-4 rounded-2xl bg-fill px-4 py-3 text-[15px] font-semibold">{note}</p>}
            <div className="mt-5 flex gap-2.5">
              <Count n={okRows} word="bereit" tone="ok" />
              <Count n={dupRows.length} word="schon da" tone="warn" />
              <Count n={errorRows.length} word="offen" tone={errorRows.length ? "bad" : "plain"} />
            </div>

            {okRows > 0 && (
              <ul className="mt-5 flex flex-col gap-1.5" aria-label="Bereit zur Übernahme">
                {checks
                  .filter((c) => !c.errors.length && !c.duplicate)
                  .slice(0, 6)
                  .map((c, i) => (
                    <li key={c.row} className={`${tile} im-ok flex items-center gap-3 px-4 py-3`} style={{ animationDelay: `${i * 50}ms` }}>
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0 text-live">
                        <path d="M5 12.5l4.5 4.5L19 7.5" />
                      </svg>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15.5px] font-semibold">{rowTitle(c)}</span>
                        {c.warnings[0] && <span className="block truncate text-[14.5px] font-medium text-soft">{c.warnings[0]}</span>}
                      </span>
                    </li>
                  ))}
                {okRows > 6 && <li className="px-1 pt-1 text-[15px] font-semibold text-soft">und {okRows - 6} weitere</li>}
              </ul>
            )}

            {dupRows.length > 0 && (
              <>
                <h3 className="mt-7 text-[18px] font-bold tracking-tight">Schon vorhanden</h3>
                <div className="mt-3 flex gap-2" role="radiogroup" aria-label="Was mit vorhandenen Einträgen passiert">
                  {(["skip", "update"] as Decision[]).map((d) => (
                    <button
                      key={d}
                      role="radio"
                      aria-checked={defaultDecision === d}
                      onClick={() => setDefaultDecision(d)}
                      className={`h-10 rounded-full px-4 text-[14.5px] font-semibold transition ${
                        defaultDecision === d ? "bg-ink text-paper" : "bg-fill text-ink"
                      }`}
                    >
                      {d === "skip" ? "Alle überspringen" : "Alle aktualisieren"}
                    </button>
                  ))}
                </div>
                <ul className="mt-3 flex flex-col gap-2">
                  {dupRows.slice(0, 60).map((c) => {
                    const cur = decisions[c.row] || defaultDecision;
                    const options: Decision[] = c.duplicate!.inFile ? ["skip"] : ["skip", "update"];
                    if (c.duplicate!.allowNew) options.push("new");
                    return (
                      <li key={c.row} className={`${tile} flex flex-wrap items-center gap-3 px-4 py-3`}>
                        <p className="min-w-0 flex-1 text-[15px] font-semibold">
                          Zeile {c.row}: {c.duplicate!.label}
                        </p>
                        <select
                          value={options.includes(cur) ? cur : "skip"}
                          onChange={(e) => setDecisions((m) => ({ ...m, [c.row]: e.target.value as Decision }))}
                          aria-label={`Zeile ${c.row}`}
                          className="h-10 rounded-full im-field px-3 text-[14.5px] font-semibold outline-none"
                        >
                          {options.map((o) => (
                            <option key={o} value={o}>
                              {o === "skip" ? "Überspringen" : o === "update" ? "Aktualisieren" : "Neu anlegen"}
                            </option>
                          ))}
                        </select>
                      </li>
                    );
                  })}
                  {dupRows.length > 60 && <li className="px-1 text-[15px] font-semibold">und {dupRows.length - 60} weitere nach deiner Wahl oben</li>}
                </ul>
              </>
            )}

            {strangers.length > 0 && (
              <>
                <h3 className="mt-7 text-[18px] font-bold tracking-tight">Wer ist das?</h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {strangers.slice(0, 40).map((n) => {
                    const v = who[n] || "";
                    const known = (ov?.team || []).some((p) => p.email === v);
                    return (
                      <li key={n} className={`${tile} flex flex-wrap items-center gap-2 px-4 py-3`}>
                        <p className="min-w-[7rem] flex-1 text-[16px] font-bold">{n}</p>
                        <select
                          value={known ? v : ""}
                          onChange={(e) => setWho((m) => ({ ...m, [n]: e.target.value }))}
                          aria-label={`${n} im Team`}
                          className="h-11 max-w-[13rem] rounded-full im-field px-3 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-primary/50"
                        >
                          <option value="">Neu im Team</option>
                          {(ov?.team || []).map((p) => (
                            <option key={p.email} value={p.email}>
                              {p.name}
                            </option>
                          ))}
                        </select>
                        {!known && (
                          <input
                            value={v}
                            onChange={(e) => setWho((m) => ({ ...m, [n]: e.target.value }))}
                            type="email"
                            inputMode="email"
                            autoComplete="off"
                            placeholder="E-Mail"
                            aria-label={`E-Mail von ${n}`}
                            className="h-11 min-w-[11rem] flex-1 rounded-full im-field px-4 text-[15px] font-semibold outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/50"
                          />
                        )}
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {openErrors.length > 0 && (
              <>
                <h3 className="mt-7 text-[18px] font-bold tracking-tight">Hier fehlt noch etwas</h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {openErrors.slice(0, 60).map((c) => {
                    const i = checks.indexOf(c);
                    return (
                      <li key={c.row} className={`${tile} px-4 py-3.5`}>
                        <p className="text-[15.5px] font-bold">{rowTitle(c)}</p>
                        <p className="mt-0.5 text-[14.5px] font-semibold text-danger is-plain">{c.errors.filter((e) => !e.startsWith("Mitarbeiter „")).join(", ")}</p>
                        <div className="mt-2.5 flex flex-wrap gap-2">
                          {fixFields(c).map((f) => (
                            <input
                              key={f.key}
                              value={fixes[i]?.[f.key] ?? c.values[f.key] ?? ""}
                              onChange={(e) => setFixes((m) => ({ ...m, [i]: { ...(m[i] || {}), [f.key]: e.target.value } }))}
                              placeholder={f.label}
                              aria-label={`${f.label} für ${rowTitle(c)}`}
                              inputMode={f.key === "zip" ? "numeric" : f.key === "email" ? "email" : undefined}
                              autoComplete="off"
                              className="h-11 min-w-[9rem] flex-1 rounded-full im-field px-4 text-[15px] font-semibold outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/50"
                            />
                          ))}
                        </div>
                      </li>
                    );
                  })}
                  {openErrors.length > 60 && <li className="px-1 text-[15px] font-semibold">und {openErrors.length - 60} weitere — im Protokoll nach der Übernahme</li>}
                </ul>
              </>
            )}
            {errorRows.length > 0 && (
              <div className="mt-3 flex flex-wrap items-center gap-3">
                {hasFixes ? (
                  <button className={secondary} disabled={busy} onClick={() => void applyFixes()}>
                    {busy ? "Wird geprüft …" : "Ergänzen und neu prüfen"}
                  </button>
                ) : (
                  <p className="px-1 text-[15px] font-semibold text-soft">Was unvollständig bleibt, wird nicht übernommen.</p>
                )}
              </div>
            )}

            <label className={`${tile} mt-7 flex cursor-pointer items-start gap-3 px-4 py-4`}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-ink)]"
              />
              <span className="text-[15px] font-semibold leading-snug">
                Ich darf diese Daten an Stundello übertragen. Personen werden erst eingeladen, wenn ich es auslöse.
              </span>
            </label>
            <div className="mt-6 flex justify-end">
              {nextTable && (
                <button className={`${secondary} mr-2 !h-11`} disabled={busy} onClick={() => void openTable(nextTable, queue.slice(1))}>
                  Auslassen
                </button>
              )}
              <button className={primary} disabled={!consent || busy || okRows + dupRows.length === 0} onClick={() => void runImport()}>
                {okRows + dupRows.length} übernehmen
              </button>
            </div>
          </div>
        )}

        {view === "run" && (
          <div className="flex flex-col items-center py-12 text-center">
            <IrisLoop size={64} />
            <p className="mt-6 text-[18px] font-bold">
              {progress.done} von {progress.total}
            </p>
            <div className="mt-4 h-2 w-full max-w-xs overflow-hidden rounded-full bg-fill">
              <div
                className="h-full w-full origin-left rounded-full bg-ink transition-transform duration-500 [transition-timing-function:cubic-bezier(.32,.72,0,1)]"
                style={{ transform: `scaleX(${progress.total ? progress.done / progress.total : 0})` }}
              />
            </div>
          </div>
        )}

        {view === "done" && (
          <div className="animate-rise">
            {header(result ? "Übernommen" : "Noch nicht eingeladen", () => setView("start"))}
            {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
            {result && (
              <>
                <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                  <Count n={result.counts.created} word="neu" tone="ok" />
                  <Count n={result.counts.updated} word="aktualisiert" tone="plain" />
                  <Count n={result.counts.skipped} word="übersprungen" tone="warn" />
                  <Count n={result.counts.failed} word="mit Fehler" tone={result.counts.failed ? "bad" : "plain"} />
                </div>
                <div className="mt-5 flex flex-wrap gap-2">
                  {(result.counts.failed > 0 || result.counts.skipped > 0) && (
                    <a className={secondary} href={`/api/admin/import?log=${result.batchId}`}>
                      Protokoll laden
                    </a>
                  )}
                  {undoAsk === result.batchId ? (
                    <>
                      <button className={secondary} onClick={() => setUndoAsk(null)}>
                        Behalten
                      </button>
                      <button
                        className="inline-flex h-10 items-center rounded-full bg-danger px-4 text-[14.5px] font-semibold text-white"
                        disabled={busy}
                        onClick={() => void undo(result.batchId).then(() => setView("start"))}
                      >
                        Neu angelegte entfernen
                      </button>
                    </>
                  ) : (
                    <button className={secondary} onClick={() => setUndoAsk(result.batchId)}>
                      Rückgängig
                    </button>
                  )}
                </div>
              </>
            )}
            {(result ? pendingOfResult : pending).length > 0 && (
              <>
                <h3 className="mt-7 text-[18px] font-bold tracking-tight">Einladen, wenn du so weit bist</h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {(result ? pendingOfResult : pending).slice(0, 100).map((p) => (
                    <li key={p.email} className={`${tile} flex items-center gap-3 px-4 py-3`}>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15.5px] font-semibold">{p.name}</p>
                        <p className="truncate text-[14.5px] font-medium text-ink/75">{p.email}</p>
                      </div>
                      <button className={secondary} disabled={invited[p.email] === "busy"} onClick={() => void invite(p.email)}>
                        {invited[p.email] === "busy" ? "…" : invited[p.email] === "fail" ? "Nochmal" : "Einladen"}
                      </button>
                    </li>
                  ))}
                </ul>
              </>
            )}
            <div className="mt-7 flex justify-end">
              {nextTable ? (
                <button className={primary} disabled={busy} onClick={() => void openTable(nextTable, queue.slice(1))}>
                  Weiter: {nextTable.rows.length} {labelOf(nextTable.kind)}
                </button>
              ) : (
                <button className={primary} onClick={onClose}>
                  Fertig
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** Öffnet den Assistenten auf das Ereignis „schifta:open-import" (Einstieg, Erste Schritte). */
export function ImportWizardHost() {
  const [open, setOpen] = useState(false);
  const [source, setSource] = useState("");
  const [files, setFiles] = useState<File[] | undefined>();
  useEffect(() => {
    const on = (e?: Event) => {
      setFiles((e as CustomEvent<{ files?: File[] }> | undefined)?.detail?.files);
      try {
        sessionStorage.removeItem("schifta:open-import");
        setSource(sessionStorage.getItem("schifta:import-source") || "");
        sessionStorage.removeItem("schifta:import-source");
      } catch {
        /* ignorieren */
      }
      setOpen(true);
    };
    try {
      if (sessionStorage.getItem("schifta:open-import") === "1") on();
    } catch {
      /* ignorieren */
    }
    window.addEventListener("schifta:open-import", on);
    return () => window.removeEventListener("schifta:open-import", on);
  }, []);
  return (
    <ImportWizard
      open={open}
      source={source}
      files={files}
      onClose={() => {
        setOpen(false);
        window.dispatchEvent(new Event("schifta:company-changed"));
      }}
    />
  );
}
