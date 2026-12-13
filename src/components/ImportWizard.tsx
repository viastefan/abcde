"use client";

/**
 * Daten übernehmen (13.12.2026) — geführter Assistent für Admins:
 * Art wählen → Datei (CSV/XLSX/ICS) oder Kalender-Adresse → Spalten
 * zuordnen → Prüfung mit zeilengenauen Fehlern und Duplikaten →
 * Einwilligung → Übernahme in Abschnitten → Bericht mit Protokoll,
 * Rückgängig und Einladen. Der Server prüft jeden Abschnitt selbst
 * (/api/admin/import); hier wird nur angezeigt und entschieden.
 * Importierte Mitarbeiter werden NICHT automatisch eingeladen.
 */
import LeadHeading from "./LeadHeading";
import { useCallback, useEffect, useMemo, useState } from "react";
import { IrisLoop } from "./IrisMoments";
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
type Pending = { email: string; name: string; batchId: string };
type Overview = {
  batches: Batch[];
  sources: Source[];
  presets: { id: string; label: string; note: string }[];
  kinds: { kind: Kind; label: string; fields: Field[] }[];
  pendingInvites: Pending[];
  team: { email: string; name: string }[];
};
type Check = {
  row: number;
  values: Record<string, string>;
  errors: string[];
  warnings: string[];
  duplicate?: { label: string; inFile?: boolean; allowNew: boolean };
};
type Decision = "skip" | "update" | "new";
type View = "start" | "file" | "map" | "check" | "run" | "done";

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
const tile = "rounded-[22px] bg-white";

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
  const color = tone === "ok" ? "text-live" : tone === "bad" ? "text-danger" : tone === "warn" ? "text-[#b7791f]" : "text-ink";
  return (
    <div className={`${tile} flex-1 px-4 py-3.5`}>
      <div className={`text-[26px] font-bold leading-none tracking-tight ${color}`}>{n}</div>
      <div className="mt-1.5 text-[14.5px] font-semibold text-ink">{word}</div>
    </div>
  );
}

export default function ImportWizard({ open, onClose, startKind }: { open: boolean; onClose: () => void; startKind?: Kind }) {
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
    void load();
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

  async function runCheck() {
    setBusy(true);
    setError("");
    const r = await post<{ checks: Check[] }>({ action: "check", kind, mapping: prepared.mapping, rows: prepared.rows });
    setBusy(false);
    if (!r.ok) {
      setError(r.data.error || "Die Prüfung hat nicht geklappt.");
      return;
    }
    setChecks(r.data.checks);
    setDecisions({});
    setView("check");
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
            <LeadHeading as="h2" className="pr-12" strong="Daten übernehmen." soft="Aus Excel, CSV oder deinem Kalender. Schifta prüft alles, bevor etwas gespeichert wird." />
            {!ov && !error && (
              <div className="grid place-items-center py-14">
                <IrisLoop size={56} />
              </div>
            )}
            {ov && (
              <>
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
                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                      className="h-10 max-w-[14rem] rounded-full bg-fill px-3 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-primary/50"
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
                  className="h-10 max-w-[14rem] rounded-full bg-fill px-3 text-[15px] font-semibold outline-none focus:ring-2 focus:ring-primary/50"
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
            {header("Vorschau", () => setView("map"))}
            <div className="mt-5 flex gap-2.5">
              <Count n={okRows} word="bereit" tone="ok" />
              <Count n={dupRows.length} word="schon da" tone="warn" />
              <Count n={errorRows.length} word="mit Fehler" tone={errorRows.length ? "bad" : "plain"} />
            </div>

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
                          className="h-10 rounded-full bg-fill px-3 text-[14.5px] font-semibold outline-none"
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

            {errorRows.length > 0 && (
              <>
                <h3 className="mt-7 text-[18px] font-bold tracking-tight">Werden nicht übernommen</h3>
                <ul className="mt-3 flex flex-col gap-2">
                  {errorRows.slice(0, 60).map((c) => (
                    <li key={c.row} className="rounded-[22px] bg-danger/10 px-4 py-3 text-[15px] font-semibold text-danger">
                      Zeile {c.row}: {c.errors.join(", ")}
                    </li>
                  ))}
                  {errorRows.length > 60 && <li className="px-1 text-[15px] font-semibold">und {errorRows.length - 60} weitere — im Protokoll nach der Übernahme</li>}
                </ul>
              </>
            )}

            <label className={`${tile} mt-7 flex cursor-pointer items-start gap-3 px-4 py-4`}>
              <input
                type="checkbox"
                checked={consent}
                onChange={(e) => setConsent(e.target.checked)}
                className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--color-ink)]"
              />
              <span className="text-[15px] font-semibold leading-snug">
                Ich darf diese Daten an Schifta übertragen. Personen werden erst eingeladen, wenn ich es auslöse.
              </span>
            </label>
            <div className="mt-6 flex justify-end">
              <button className={primary} disabled={!consent || okRows + dupRows.length === 0} onClick={() => void runImport()}>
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
              <button className={primary} onClick={onClose}>
                Fertig
              </button>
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
  useEffect(() => {
    const on = () => {
      try {
        sessionStorage.removeItem("schifta:open-import");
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
      onClose={() => {
        setOpen(false);
        window.dispatchEvent(new Event("schifta:company-changed"));
      }}
    />
  );
}
