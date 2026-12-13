"use client";

import { useCallback, useEffect, useState } from "react";
import Sheet from "./Sheet";
import { DateInput } from "./TimeField";

/**
 * Löhne und Einkünfte (Stefan, 14.12.2026). Eine Fläche, zwei Linsen:
 * Die Leitung sieht je Monat alle Löhne, gibt frei (mit Beweis) und
 * vermerkt die Auszahlung. Jede andere Person sieht ihre Einkünfte der
 * letzten Monate, den Stand und ihren Vertrag, den sie hier
 * unterschreibt. Zahlen kommen nur aus /api/wages und /api/employment.
 */

type Employment = {
  email: string;
  hourlyRate: number;
  kind: string;
  hoursPerWeek?: number;
  startDate?: string;
  note?: string;
  status: "angeboten" | "unterschrieben" | "manuell";
  byName: string;
  at: string;
  signedName?: string;
  signedAt?: string;
  termsDigest: string;
};
type WageRecord = {
  amount: number;
  proofDigest: string;
  approvedAt: string;
  approvedByName: string;
  paidAt?: string;
  paidByName?: string;
  method?: "ueberweisung" | "bar" | "lohnbuero";
  reference?: string;
};
type Line = {
  email: string;
  name: string;
  month: string;
  status: "ohne-vertrag" | "offen" | "freigegeben" | "ausgezahlt";
  amount: number | null;
  minutes: number;
  shifts: number;
  shiftsOpen: number;
  hourlyRate?: number;
  changedSinceApproval?: boolean;
  record?: WageRecord;
  employment?: Employment | null;
};

const euro = (v: number) => v.toLocaleString("de-DE", { style: "currency", currency: "EUR" });
const hours = (min: number) => `${(min / 60).toLocaleString("de-DE", { maximumFractionDigits: 1 })} Std.`;
const monthName = (m: string) =>
  new Date(`${m}-15T12:00:00`).toLocaleDateString("de-DE", { month: "long", year: "numeric" });
const monthShort = (m: string) => new Date(`${m}-15T12:00:00`).toLocaleDateString("de-DE", { month: "short" });
const dayDe = (iso?: string) =>
  iso ? new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "long", year: "numeric" }) : "";
const METHOD: Record<string, string> = { ueberweisung: "Überweisung", bar: "Bar gegen Quittung", lohnbuero: "Über das Lohnbüro" };

const STATUS: Record<Line["status"], { word: string; cls: string }> = {
  "ohne-vertrag": { word: "Ohne Vertrag", cls: "bg-paper text-soft" },
  offen: { word: "Offen", cls: "bg-paper text-ink" },
  freigegeben: { word: "Freigegeben", cls: "wage-chip-blue" },
  ausgezahlt: { word: "Ausgezahlt", cls: "wage-chip-done" },
};

function Chip({ status }: { status: Line["status"] }) {
  const s = STATUS[status];
  return <span className={`shrink-0 rounded-full px-3 py-1 text-[14px] font-semibold ${s.cls}`}>{s.word}</span>;
}

async function post(url: string, body: unknown): Promise<{ ok: boolean; error?: string }> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { ok: false, error: "Keine Verbindung." };
  const d = await r.json().catch(() => ({}));
  return r.ok ? { ok: true } : { ok: false, error: d.error || "Das hat nicht geklappt." };
}

export default function WagesPanel({ className = "" }: { className?: string }) {
  const [data, setData] = useState<{ role: "lead" | "member"; month?: string; months: string[]; lines: Line[]; employment?: Employment | null } | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async (m?: string | null) => {
    const r = await fetch(`/api/wages${m ? `?month=${m}` : ""}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !d) {
      setErr(d?.error || "Löhne konnten nicht geladen werden.");
      return;
    }
    setErr("");
    setData(d);
    if (d.month) setMonth(d.month);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (err) return <p className={`${className} text-[15px] font-semibold text-soft`}>{err}</p>;
  if (!data) return <div className={`${className} h-40 animate-pulse rounded-card bg-fill`} />;

  return data.role === "lead" ? (
    <LeadWages className={className} data={data} month={month || data.months[0]} onMonth={(m) => { setMonth(m); void load(m); }} reload={() => load(month)} />
  ) : (
    <MyEarnings className={className} lines={data.lines} employment={data.employment || null} reload={() => load()} />
  );
}

/* ── Leitung ─────────────────────────────────────────────────────────── */

function LeadWages({
  className,
  data,
  month,
  onMonth,
  reload,
}: {
  className: string;
  data: { months: string[]; lines: Line[] };
  month: string;
  onMonth: (m: string) => void;
  reload: () => Promise<void> | void;
}) {
  const [open, setOpen] = useState<Line | null>(null);
  const lines = data.lines;
  const total = lines.reduce((s, l) => s + (l.amount || 0), 0);
  const paid = lines.filter((l) => l.status === "ausgezahlt").reduce((s, l) => s + (l.amount || 0), 0);
  const toApprove = lines.filter((l) => l.status === "offen" && l.shifts > 0).length;

  return (
    <div className={className}>
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {data.months.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onMonth(m)}
            className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold transition ${m === month ? "bg-ink text-paper" : "bg-fill text-ink hover:opacity-80"}`}
          >
            {monthShort(m)}
          </button>
        ))}
      </div>

      <div className="mt-6">
        <p className="text-[15px] font-semibold text-soft">{monthName(month)}, brutto</p>
        <p className="mt-1 text-[40px] font-bold leading-none tabular-nums tracking-tight">{euro(total)}</p>
        <p className="mt-2 text-[15px] font-semibold text-soft">
          {paid > 0 ? `${euro(paid)} ausgezahlt` : "Noch nichts ausgezahlt"}
          {toApprove > 0 ? `, ${toApprove} warten auf Freigabe` : ""}
        </p>
        {lines.some((l) => l.shifts > 0 || l.record) && (
          <a href={`/api/wages/pdf?month=${month}&all=1`} download className="docs-link mt-3">
            Alle Lohnzettel als PDF laden
          </a>
        )}
      </div>

      <ul className="mt-6 flex flex-col gap-2">
        {lines.map((l) => (
          <li key={l.email}>
            <button type="button" onClick={() => setOpen(l)} className="block w-full rounded-card bg-fill px-5 py-4 text-left transition hover:opacity-90">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[16px] font-semibold">{l.name}</span>
                {l.amount !== null && <span className="shrink-0 text-[17px] font-bold tabular-nums">{euro(l.amount)}</span>}
              </span>
              <span className="mt-1.5 flex items-center justify-between gap-3">
                <span className="min-w-0 text-[14px] font-medium text-soft">
                  {l.status === "ohne-vertrag" ? "Kein Stundenlohn hinterlegt" : `${hours(l.minutes)}, ${l.shifts} ${l.shifts === 1 ? "Schicht" : "Schichten"}`}
                  {l.shiftsOpen > 0 ? `, ${l.shiftsOpen} offen` : ""}
                </span>
                <Chip status={l.status} />
              </span>
            </button>
          </li>
        ))}
        {lines.length === 0 && <li className="rounded-card bg-fill px-5 py-4 text-[15px] font-semibold text-soft">Noch keine Mitarbeiter in der Firma.</li>}
      </ul>
      <p className="mt-4 text-[14px] font-medium text-soft">
        Beträge sind brutto aus freigegebenen Zeiten, Stundenlohn und Zuschlägen. Steuern und Abgaben rechnet dein Lohnbüro.
      </p>

      <LeadSheet line={open} month={month} onClose={() => setOpen(null)} onDone={async () => { setOpen(null); await reload(); }} />
    </div>
  );
}

function LeadSheet({ line, month, onClose, onDone }: { line: Line | null; month: string; onClose: () => void; onDone: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"ueberweisung" | "bar" | "lohnbuero">("ueberweisung");
  const [reference, setReference] = useState("");
  const [contract, setContract] = useState(false);
  useEffect(() => {
    setError("");
    setReference(line ? `Lohn ${monthName(month)}` : "");
    setContract(false);
  }, [line, month]);

  const act = async (body: Record<string, unknown>) => {
    if (!line) return;
    setBusy(true);
    setError("");
    const r = await post("/api/wages", { month, email: line.email, ...body });
    setBusy(false);
    if (!r.ok) setError(r.error || "");
    else await onDone();
  };

  const l = line;
  return (
    <Sheet open={!!l} onClose={onClose} label={l ? l.name : "Lohn"}>
      {l && !contract && (
        <div className="pb-4">
          <p className="pr-12 text-[16px] font-semibold text-soft">{monthName(month)}</p>
          {l.amount !== null && <p className="mt-2 text-[36px] font-bold leading-none tabular-nums tracking-tight">{euro(l.amount)}</p>}

          <div className="mt-5 rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
            <Row k="Zeiten" v={`${hours(l.minutes)} aus ${l.shifts} freigegebenen Schichten`} />
            {l.hourlyRate ? <Row k="Stundenlohn" v={euro(l.hourlyRate)} /> : null}
            <Row k="Vertrag" v={contractWord(l.employment)} />
            {l.record && <Row k="Freigegeben" v={`${dayDe(l.record.approvedAt)}, ${l.record.approvedByName}`} />}
            {l.record?.paidAt && <Row k="Ausgezahlt" v={`${dayDe(l.record.paidAt)}, ${METHOD[l.record.method || "ueberweisung"]}`} />}
            {l.record && <Row k="Prüfsumme" v={l.record.proofDigest.slice(0, 12)} mono />}
          </div>
          {l.changedSinceApproval && !l.record?.paidAt && (
            <p className="mt-3 text-[15px] font-semibold text-ink">Seit der Freigabe haben sich Zeiten geändert. Nimm die Freigabe zurück und gib neu frei.</p>
          )}

          {l.status === "freigegeben" && (
            <div className="mt-5">
              <div className="flex flex-wrap gap-2">
                {(["ueberweisung", "bar", "lohnbuero"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMethod(m)} className={`rounded-full px-4 py-2 text-[15px] font-semibold ${method === m ? "bg-ink text-paper" : "bg-fill text-ink"}`}>
                    {METHOD[m]}
                  </button>
                ))}
              </div>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder="Verwendungszweck oder Quittungsnummer"
                className="mt-3 h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft focus:ring-2 focus:ring-ink/30"
              />
            </div>
          )}

          {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}

          <div className="mt-6 flex flex-col gap-2">
            {l.status === "ohne-vertrag" && (
              <button type="button" onClick={() => setContract(true)} className="w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper">
                Vertrag anlegen
              </button>
            )}
            {l.status === "offen" && (
              <button type="button" disabled={busy || l.shifts === 0} onClick={() => void act({ action: "approve" })} className="w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
                {l.shifts === 0 ? "Noch keine freigegebenen Zeiten" : `Lohn für ${l.name.split(" ")[0]} freigeben`}
              </button>
            )}
            {l.status === "freigegeben" && (
              <button type="button" disabled={busy} onClick={() => void act({ action: "pay", method, reference })} className="w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
                Auszahlung an {l.name.split(" ")[0]} vermerken
              </button>
            )}
            {l.status === "freigegeben" && (
              <button type="button" disabled={busy} onClick={() => void act({ action: "revoke" })} className="w-full py-2 text-[15px] font-semibold text-soft">
                Freigabe zurücknehmen
              </button>
            )}
            {(l.shifts > 0 || l.record) && (
              <a
                href={`/api/wages/pdf?month=${month}&email=${encodeURIComponent(l.email)}`}
                download
                className="flex w-full items-center justify-center rounded-full bg-fill py-3 text-[16px] font-semibold text-ink"
              >
                Lohnzettel als PDF laden
              </a>
            )}
            {l.status !== "ohne-vertrag" && (
              <button type="button" onClick={() => setContract(true)} className="w-full py-2 text-[15px] font-semibold text-soft">
                Vertrag ansehen oder ändern
              </button>
            )}
          </div>
        </div>
      )}
      {l && contract && <ContractForm line={l} onSaved={onDone} onBack={() => setContract(false)} />}
    </Sheet>
  );
}

function contractWord(e?: Employment | null): string {
  if (!e) return "Keiner";
  if (e.status === "angeboten") return `Wartet auf Unterschrift seit ${dayDe(e.at)}`;
  if (e.status === "unterschrieben") return `In der App unterschrieben am ${dayDe(e.signedAt)}`;
  return `Von Hand eingetragen am ${dayDe(e.at)}`;
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <span className="shrink-0 text-soft">{k}</span>
      <span className={`text-right font-semibold ${mono ? "font-mono text-[14px]" : ""}`}>{v}</span>
    </div>
  );
}

function ContractForm({ line, onSaved, onBack }: { line: Line; onSaved: () => Promise<void>; onBack: () => void }) {
  const e = line.employment;
  const [rate, setRate] = useState(e ? String(e.hourlyRate).replace(".", ",") : line.hourlyRate ? String(line.hourlyRate).replace(".", ",") : "");
  const [kind, setKind] = useState(e?.kind || "Minijob");
  const [hpw, setHpw] = useState(e?.hoursPerWeek ? String(e.hoursPerWeek) : "");
  const [start, setStart] = useState(e?.startDate || "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const save = async (mode: "angebot" | "manuell") => {
    setBusy(true);
    setError("");
    const r = await post("/api/employment", { email: line.email, hourlyRate: rate, kind, hoursPerWeek: hpw, startDate: start, mode });
    setBusy(false);
    if (!r.ok) setError(r.error || "");
    else await onSaved();
  };
  const field = "h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft focus:ring-2 focus:ring-ink/30";
  return (
    <div className="pb-4">
      <p className="pr-12 text-[16px] font-semibold text-soft">Arbeitsvertrag für {line.name}</p>
      {e && <p className="mt-2 text-[15px] font-semibold">{contractWord(e)}</p>}
      {e && (
        <a href={`/api/wages/pdf?kind=employment&email=${encodeURIComponent(line.email)}`} download className="docs-link mt-2">
          Vertrag als PDF laden
        </a>
      )}
      <div className="mt-5 flex flex-col gap-3">
        <input value={rate} onChange={(x) => setRate(x.target.value)} inputMode="decimal" placeholder="Stundenlohn in €" className={field} aria-label="Stundenlohn in Euro" />
        <div className="flex flex-wrap gap-2">
          {["Minijob", "Teilzeit", "Vollzeit", "Aushilfe"].map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-full px-4 py-2 text-[15px] font-semibold ${kind === k ? "bg-ink text-paper" : "bg-fill text-ink"}`}>
              {k}
            </button>
          ))}
        </div>
        <input value={hpw} onChange={(x) => setHpw(x.target.value)} inputMode="numeric" placeholder="Stunden je Woche (optional)" className={field} aria-label="Stunden je Woche" />
        <DateInput value={start} onChange={(x) => setStart(x.target.value)}  className={field} aria-label="Beginn" />
      </div>
      {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
      <div className="mt-6 flex flex-col gap-2">
        <button type="button" disabled={busy} onClick={() => void save("angebot")} className="w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
          An {line.name.split(" ")[0]} zum Unterschreiben senden
        </button>
        <button type="button" disabled={busy} onClick={() => void save("manuell")} className="w-full rounded-full bg-fill py-3 text-[16px] font-semibold text-ink disabled:opacity-50">
          Liegt auf Papier vor, so eintragen
        </button>
        <button type="button" onClick={onBack} className="w-full py-2 text-[15px] font-semibold text-soft">
          Zurück zum Lohn
        </button>
      </div>
    </div>
  );
}

/* ── Eigene Einkünfte ────────────────────────────────────────────────── */

function MyEarnings({ className, lines, employment, reload }: { className: string; lines: Line[]; employment: Employment | null; reload: () => Promise<void> | void }) {
  const [open, setOpen] = useState<Line | null>(null);
  const [sign, setSign] = useState(false);
  const now = lines[0];
  const paidYear = lines.filter((l) => l.status === "ausgezahlt").reduce((s, l) => s + (l.amount || 0), 0);

  return (
    <div className={className}>
      {employment?.status === "angeboten" && (
        <button type="button" onClick={() => setSign(true)} className="tile-blue mb-5 flex w-full items-center gap-4 rounded-card p-5 text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/vertrag.png" alt="" aria-hidden className="h-12 w-12 shrink-0 object-contain" />
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-bold">Dein Vertrag wartet auf dich</span>
            <span className="tile-sub mt-0.5 block text-[15px] font-semibold">
              {euro(employment.hourlyRate)} je Stunde, {employment.kind}. Lesen und unterschreiben.
            </span>
          </span>
        </button>
      )}

      {now && (
        <div>
          <p className="text-[15px] font-semibold text-soft">{monthName(now.month)}, brutto</p>
          {now.amount !== null && <p className="mt-1 text-[40px] font-bold leading-none tabular-nums tracking-tight">{euro(now.amount)}</p>}
          <p className="mt-2 text-[15px] font-semibold text-soft">
            {now.amount === null
              ? "Sobald dein Vertrag gilt, siehst du hier deinen Lohn."
              : `${hours(now.minutes)} freigegeben${now.shiftsOpen > 0 ? `, ${now.shiftsOpen} ${now.shiftsOpen === 1 ? "Schicht wartet" : "Schichten warten"} noch auf Freigabe` : ""}`}
          </p>
        </div>
      )}

      <ul className="mt-6 flex flex-col gap-2">
        {lines.map((l) => (
          <li key={l.month}>
            <button type="button" onClick={() => setOpen(l)} className="block w-full rounded-card bg-fill px-5 py-4 text-left transition hover:opacity-90">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[16px] font-semibold">{monthName(l.month)}</span>
                {l.amount !== null && l.shifts > 0 && <span className="shrink-0 text-[17px] font-bold tabular-nums">{euro(l.amount)}</span>}
              </span>
              <span className="mt-1.5 flex items-center justify-between gap-3">
                <span className="min-w-0 text-[14px] font-medium text-soft">{l.shifts > 0 ? `${hours(l.minutes)}, ${l.shifts} ${l.shifts === 1 ? "Schicht" : "Schichten"}` : "Keine freigegebenen Zeiten"}</span>
                {(l.shifts > 0 || l.record) && <Chip status={l.status} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {paidYear > 0 && <p className="mt-4 text-[15px] font-semibold text-soft">In den letzten sechs Monaten ausgezahlt: {euro(paidYear)}</p>}

      <div className="mt-6 rounded-card bg-fill px-5 py-4">
        <p className="text-[16px] font-semibold">Dein Vertrag</p>
        <p className="mt-1 text-[15px] font-medium text-soft">
          {employment ? `${euro(employment.hourlyRate)} je Stunde, ${employment.kind}. ${contractWord(employment)}.` : "Noch kein Vertrag in der App. Frag deine Leitung."}
        </p>
        {employment && (
          <a href="/api/wages/pdf?kind=employment" download className="docs-link mt-3">
            Als PDF laden
          </a>
        )}
      </div>
      <p className="mt-4 text-[14px] font-medium text-soft">Beträge sind brutto. Deine Lohnabrechnung mit Steuern und Abgaben kommt vom Lohnbüro.</p>

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open ? monthName(open.month) : "Monat"}>
        {open && (
          <div className="pb-4">
            {open.amount !== null && <p className="text-[36px] font-bold leading-none tabular-nums tracking-tight">{euro(open.amount)}</p>}
            <div className="mt-5 rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
              <Row k="Stand" v={STATUS[open.status].word} />
              <Row k="Zeiten" v={`${hours(open.minutes)} aus ${open.shifts} freigegebenen Schichten`} />
              {open.hourlyRate ? <Row k="Stundenlohn" v={euro(open.hourlyRate)} /> : null}
              {open.record && <Row k="Freigegeben" v={`${dayDe(open.record.approvedAt)}, ${open.record.approvedByName}`} />}
              {open.record?.paidAt && <Row k="Ausgezahlt" v={`${dayDe(open.record.paidAt)}, ${METHOD[open.record.method || "ueberweisung"]}`} />}
              {open.record?.reference && <Row k="Zweck" v={open.record.reference} />}
              {open.record && <Row k="Prüfsumme" v={open.record.proofDigest.slice(0, 12)} mono />}
            </div>
            <p className="mt-3 text-[14px] font-medium text-soft">Die Prüfsumme steht auch im Protokoll der Firma. Ändert sich eine Zeit später, passt sie nicht mehr.</p>
            <a
              href={`/api/wages/pdf?month=${open.month}`}
              download
              className="mt-5 flex w-full items-center justify-center rounded-full bg-ink py-3 text-[16px] font-semibold text-paper"
            >
              Lohnzettel als PDF laden
            </a>
          </div>
        )}
      </Sheet>

      <SignSheet open={sign} employment={employment} onClose={() => setSign(false)} onSigned={async () => { setSign(false); await reload(); }} />
    </div>
  );
}

function SignSheet({ open, employment, onClose, onSigned }: { open: boolean; employment: Employment | null; onClose: () => void; onSigned: () => Promise<void> }) {
  const [name, setName] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!employment) return null;
  const e = employment;
  const sign = async () => {
    setBusy(true);
    setError("");
    const r = await post("/api/employment", { action: "sign", name });
    setBusy(false);
    if (!r.ok) setError(r.error || "");
    else await onSigned();
  };
  return (
    <Sheet open={open} onClose={onClose} label="Arbeitsvertrag">
      <div className="pb-4">
        <div className="rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
          <Row k="Stundenlohn" v={euro(e.hourlyRate)} />
          <Row k="Art" v={e.kind} />
          {e.hoursPerWeek ? <Row k="Stunden je Woche" v={String(e.hoursPerWeek)} /> : null}
          {e.startDate ? <Row k="Beginn" v={dayDe(`${e.startDate}T12:00:00`)} /> : null}
          <Row k="Angeboten von" v={`${e.byName}, ${dayDe(e.at)}`} />
        </div>
        <p className="mt-4 text-[15px] font-medium text-soft">
          Mit deinem Namen bestätigst du diese Bedingungen. Schifta speichert Name, Zeitpunkt und eine Prüfsumme der Bedingungen im Protokoll deiner Firma.
        </p>
        <input
          value={name}
          onChange={(x) => setName(x.target.value)}
          placeholder="Dein voller Name"
          autoComplete="name"
          className="mt-4 h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft focus:ring-2 focus:ring-ink/30"
        />
        <label className="mt-3 flex items-center gap-3 text-[15px] font-semibold">
          <input type="checkbox" checked={ok} onChange={(x) => setOk(x.target.checked)} className="h-5 w-5 accent-current" />
          Ich habe die Bedingungen gelesen.
        </label>
        {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
        <button type="button" disabled={busy || !ok || name.trim().length < 3} onClick={() => void sign()} className="mt-5 w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
          Vertrag unterschreiben
        </button>
      </div>
    </Sheet>
  );
}
