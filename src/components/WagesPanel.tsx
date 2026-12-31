"use client";

import SubFilter from "./SubFilter";
import { useCallback, useEffect, useState } from "react";
import Sheet from "./Sheet";
import Protection, { AmendForm } from "./Protection";
import { DateInput } from "./TimeField";
import { useT } from "@/lib/i18n/client";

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

type TFn = (key: string, vars?: Record<string, string | number>) => string;
type Fmt = {
  t: TFn;
  euro: (v: number) => string;
  hours: (min: number) => string;
  monthName: (m: string) => string;
  monthShort: (m: string) => string;
  day: (iso?: string) => string;
  method: (m: string) => string;
  status: (s: Line["status"]) => string;
  kind: (k: string) => string;
};
const KINDS = ["Minijob", "Teilzeit", "Vollzeit", "Aushilfe"];

/** Zahlen, Daten und Wörter in der Sprache der Person (Werte an den Server bleiben deutsch). */
function useFmt(): Fmt {
  const { t, locale } = useT();
  return {
    t,
    euro: (v) => v.toLocaleString(locale, { style: "currency", currency: "EUR" }),
    hours: (min) => t("wages.hours", { n: (min / 60).toLocaleString(locale, { maximumFractionDigits: 1 }) }),
    monthName: (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString(locale, { month: "long", year: "numeric" }),
    monthShort: (m) => new Date(`${m}-15T12:00:00`).toLocaleDateString(locale, { month: "short" }),
    day: (iso) => (iso ? new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }) : ""),
    method: (m) => t(`wages.method.${m}`),
    status: (st) => t(`wages.status.${st}`),
    kind: (k) => { const hit = KINDS.find((x) => x.toLowerCase() === k.toLowerCase()); return hit ? t(`wages.kind.${hit}`) : k; },
  };
}

const STATUS: Record<Line["status"], { cls: string }> = {
  "ohne-vertrag": { cls: "bg-paper text-soft" },
  offen: { cls: "bg-paper text-ink" },
  freigegeben: { cls: "wage-chip-blue" },
  ausgezahlt: { cls: "wage-chip-done" },
};

function Chip({ status }: { status: Line["status"] }) {
  const f = useFmt();
  const s = STATUS[status];
  return <span className={`shrink-0 rounded-full px-3 py-1 text-[14px] font-semibold ${s.cls}`}>{f.status(status)}</span>;
}

async function post(url: string, body: unknown, t: TFn): Promise<{ ok: boolean; error?: string }> {
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (!r) return { ok: false, error: t("wages.noConnection") };
  const d = await r.json().catch(() => ({}));
  return r.ok ? { ok: true } : { ok: false, error: d.error || t("wages.failed") };
}

export default function WagesPanel({ className = "" }: { className?: string }) {
  const f = useFmt();
  const [data, setData] = useState<{ role: "lead" | "member"; month?: string; months: string[]; lines: Line[]; employment?: Employment | null } | null>(null);
  const [month, setMonth] = useState<string | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(async (m?: string | null) => {
    const r = await fetch(`/api/wages${m ? `?month=${m}` : ""}`, { cache: "no-store" }).catch(() => null);
    const d = r ? await r.json().catch(() => null) : null;
    if (!r?.ok || !d) {
      setErr(d?.error || f.t("wages.loadFailed"));
      return;
    }
    setErr("");
    setData(d);
    if (d.month) setMonth(d.month);
  }, []);

  useEffect(() => {
    void load();
    const again = () => void load();
    window.addEventListener("schifta:wages", again);
    return () => window.removeEventListener("schifta:wages", again);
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
  const f = useFmt();
  const [open, setOpen] = useState<Line | null>(null);
  const lines = data.lines;
  const total = lines.reduce((s, l) => s + (l.amount || 0), 0);
  const paid = lines.filter((l) => l.status === "ausgezahlt").reduce((s, l) => s + (l.amount || 0), 0);
  const toApprove = lines.filter((l) => l.status === "offen" && l.shifts > 0).length;

  return (
    <div className={className}>
      <SubFilter
        label={f.t("cal.month")}
        value={month}
        base="__"
        options={data.months.map((m) => ({ id: m, label: f.monthName(m) }))}
        onPick={onMonth}
        fallback={
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {data.months.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onMonth(m)}
            className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-semibold transition ${m === month ? "bg-ink text-paper" : "bg-fill text-ink hover:opacity-80"}`}
          >
            {f.monthShort(m)}
          </button>
        ))}
      </div>
        }
      />

      <div className="mt-6">
        <p className="text-[15px] font-semibold text-soft">{f.t("wages.gross", { month: f.monthName(month) })}</p>
        <p className="mt-1 text-[40px] font-bold leading-none tabular-nums tracking-tight">{f.euro(total)}</p>
        <p className="mt-2 text-[15px] font-semibold text-soft">
          {paid > 0 ? f.t("wages.paidOut", { amount: f.euro(paid) }) : f.t("wages.nothingPaid")}
          {toApprove > 0 ? f.t("wages.waitingApproval", { n: toApprove }) : ""}
        </p>
        {lines.some((l) => l.shifts > 0 || l.record) && (
          <a href={`/api/wages/pdf?month=${month}&all=1`} download className="docs-link mt-3">
            {f.t("wages.allPdf")}
          </a>
        )}
      </div>

      <ul className="mt-6 flex flex-col gap-2">
        {lines.map((l) => (
          <li key={l.email}>
            <button type="button" onClick={() => setOpen(l)} className="block w-full rounded-card bg-fill px-5 py-4 text-left transition hover:opacity-90">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[16px] font-semibold">{l.name}</span>
                {l.amount !== null && <span className="shrink-0 text-[17px] font-bold tabular-nums">{f.euro(l.amount)}</span>}
              </span>
              <span className="mt-1.5 flex items-center justify-between gap-3">
                <span className="min-w-0 text-[14px] font-medium text-soft">
                  {l.status === "ohne-vertrag" ? f.t("wages.noRate") : `${f.hours(l.minutes)}, ${f.t(l.shifts === 1 ? "wages.oneShift" : "wages.nShifts", { n: l.shifts })}`}
                  {l.shiftsOpen > 0 ? f.t("wages.nOpenSuffix", { n: l.shiftsOpen }) : ""}
                </span>
                <Chip status={l.status} />
              </span>
            </button>
          </li>
        ))}
        {lines.length === 0 && <li className="rounded-card bg-fill px-5 py-4 text-[15px] font-semibold text-soft">{f.t("wages.noStaff")}</li>}
      </ul>
      <p className="mt-4 text-[14px] font-medium text-soft">
        {f.t("wages.leadNote")}
      </p>
      <Protection />

      <LeadSheet line={open} month={month} onClose={() => setOpen(null)} onDone={async () => { setOpen(null); await reload(); }} />
    </div>
  );
}

function LeadSheet({ line, month, onClose, onDone }: { line: Line | null; month: string; onClose: () => void; onDone: () => Promise<void> }) {
  const f = useFmt();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [method, setMethod] = useState<"ueberweisung" | "bar" | "lohnbuero">("ueberweisung");
  const [reference, setReference] = useState("");
  const [contract, setContract] = useState(false);
  const [amend, setAmend] = useState(false);
  useEffect(() => {
    setError("");
    setReference(line ? f.t("wages.refDefault", { month: f.monthName(month) }) : "");
    setContract(false);
    setAmend(false);
  }, [line, month]);

  const act = async (body: Record<string, unknown>) => {
    if (!line) return;
    setBusy(true);
    setError("");
    const r = await post("/api/wages", { month, email: line.email, ...body }, f.t);
    setBusy(false);
    if (!r.ok) setError(r.error || "");
    else await onDone();
  };

  const l = line;
  // Auszahlen geht auch ohne Freigabe vorab, sobald es freigegebene Zeiten gibt.
  const canPay = !!l && (l.status === "freigegeben" || (l.status === "offen" && l.shifts > 0));
  return (
    <Sheet open={!!l} onClose={onClose} label={l ? l.name : f.t("wages.wage")} onBack={contract ? () => (amend ? setAmend(false) : setContract(false)) : undefined}>
      {l && !contract && (
        <div className="pb-4">
          <p className="pr-12 text-[16px] font-semibold text-soft">{f.monthName(month)}</p>
          {l.amount !== null && <p className="mt-2 text-[36px] font-bold leading-none tabular-nums tracking-tight">{f.euro(l.amount)}</p>}

          <div className="mt-5 rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
            <Row k={f.t("wages.times")} v={f.t("wages.timesFrom", { hours: f.hours(l.minutes), n: l.shifts })} />
            {l.hourlyRate ? <Row k={f.t("wages.rate")} v={f.euro(l.hourlyRate)} /> : null}
            <Row k={f.t("wages.contract")} v={contractWord(f, l.employment)} />
            {l.record && <Row k={f.t("wages.status.freigegeben")} v={`${f.day(l.record.approvedAt)}, ${l.record.approvedByName}`} />}
            {l.record?.paidAt && <Row k={f.t("wages.status.ausgezahlt")} v={`${f.day(l.record.paidAt)}, ${f.method(l.record.method || "ueberweisung")}`} />}
            {l.record && <Row k={f.t("wages.checksum")} v={l.record.proofDigest.slice(0, 12)} mono />}
          </div>
          {l.changedSinceApproval && !l.record?.paidAt && (
            <p className="mt-3 text-[15px] font-semibold text-ink">{f.t("wages.changedSince")}</p>
          )}

          {canPay && (
            <div className="mt-5">
              <div className="flex flex-wrap gap-2">
                {(["ueberweisung", "bar", "lohnbuero"] as const).map((m) => (
                  <button key={m} type="button" onClick={() => setMethod(m)} className={`rounded-full px-4 py-2 text-[15px] font-semibold ${method === m ? "bg-ink text-paper" : "bg-fill text-ink"}`}>
                    {f.method(m)}
                  </button>
                ))}
              </div>
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                placeholder={f.t("wages.refPh")}
                className="mt-3 h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft focus:ring-2 focus:ring-ink/30"
              />
            </div>
          )}

          {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}

          <div className="mt-6 flex flex-col gap-2">
            {l.status === "ohne-vertrag" && (
              <button type="button" onClick={() => setContract(true)} className="w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper">
                {f.t("wages.createContract")}
              </button>
            )}
            {canPay && (
              <button type="button" disabled={busy} onClick={() => void act({ action: "pay", method, reference })} className="w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
                {f.t("wages.payTell")}
              </button>
            )}
            {canPay && <p className="pb-1 text-center text-[14px] font-medium text-soft">{f.t("wages.payTellSub", { name: l.name.split(" ")[0] })}</p>}
            {l.status === "offen" && (
              <button type="button" disabled={busy || l.shifts === 0} onClick={() => void act({ action: "approve" })} className="w-full rounded-full bg-fill py-3 text-[16px] font-semibold text-ink disabled:opacity-50">
                {l.shifts === 0 ? f.t("wages.noApprovedTimes") : f.t("wages.approveOnly")}
              </button>
            )}
            {l.status === "freigegeben" && (
              <button type="button" disabled={busy} onClick={() => void act({ action: "revoke" })} className="w-full py-2 text-[15px] font-semibold text-soft">
                {f.t("wages.revoke")}
              </button>
            )}
            {(l.shifts > 0 || l.record) && (
              <a
                href={`/api/wages/pdf?month=${month}&email=${encodeURIComponent(l.email)}`}
                download
                className="flex w-full items-center justify-center rounded-full bg-fill py-3 text-[16px] font-semibold text-ink"
              >
                {f.t("wages.slipPdf")}
              </a>
            )}
            {l.status !== "ohne-vertrag" && (
              <button type="button" onClick={() => setContract(true)} className="w-full py-2 text-[15px] font-semibold text-soft">
                {f.t("wages.viewContract")}
              </button>
            )}
          </div>
        </div>
      )}
      {l && contract && <ContractForm line={l} onSaved={onDone} onBack={() => setContract(false)} amend={amend} setAmend={setAmend} />}
    </Sheet>
  );
}

function contractWord(f: Fmt, e?: Employment | null): string {
  if (!e) return f.t("wages.contractNone");
  if (e.status === "angeboten") return f.t("wages.contractWaiting", { date: f.day(e.at) });
  if (e.status === "unterschrieben") return f.t("wages.contractSigned", { date: f.day(e.signedAt) });
  return f.t("wages.contractManual", { date: f.day(e.at) });
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex justify-between gap-4 py-1">
      <span className="shrink-0 text-soft">{k}</span>
      <span className={`text-right font-semibold ${mono ? "font-mono text-[14px]" : ""}`}>{v}</span>
    </div>
  );
}

function ContractForm({ line, onSaved, onBack, amend, setAmend }: { line: Line; onSaved: () => Promise<void>; onBack: () => void; amend: boolean; setAmend: (v: boolean) => void }) {
  const f = useFmt();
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
    const r = await post("/api/employment", { email: line.email, hourlyRate: rate, kind, hoursPerWeek: hpw, startDate: start, mode }, f.t);
    setBusy(false);
    if (!r.ok) setError(r.error || "");
    else await onSaved();
  };
  // Ein gültiger Vertrag hat keine Eingabefelder mehr: nur die Vertragsänderung.
  const valid = e && e.status !== "angeboten" ? e : null;
  if (amend && valid) return <AmendForm email={line.email} name={line.name} rate={valid.hourlyRate} kind={valid.kind} hoursPerWeek={valid.hoursPerWeek} onDone={onSaved} onBack={() => setAmend(false)} />;
  const field = "h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft focus:ring-2 focus:ring-ink/30";
  return (
    <div className="pb-4">
      <p className="pr-12 text-[16px] font-semibold text-soft">{f.t("wages.contractFor", { name: line.name })}</p>
      {e && <p className="mt-2 text-[15px] font-semibold">{contractWord(f, e)}</p>}
      {e && (
        <a href={`/api/wages/pdf?kind=employment&email=${encodeURIComponent(line.email)}`} download className="docs-link mt-2">
          {f.t("wages.contractPdf")}
        </a>
      )}
      {valid ? (
        <div className="mt-5">
          <div className="rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
            <Row k={f.t("wages.rate")} v={f.euro(valid.hourlyRate)} />
            <Row k={f.t("wages.kindLabel")} v={f.kind(valid.kind)} />
            {valid.hoursPerWeek ? <Row k={f.t("wages.hpw")} v={String(valid.hoursPerWeek)} /> : null}
          </div>
          <p className="mt-3 text-[15px] font-medium text-soft">{f.t("prot.wageLead")}</p>
          <button type="button" onClick={() => setAmend(true)} className="mt-6 w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper">
            {f.t("prot.amendTitle")}
          </button>
          <button type="button" onClick={onBack} className="mt-2 w-full py-2 text-[15px] font-semibold text-soft">
            {f.t("wages.backToWage")}
          </button>
        </div>
      ) : (
      <>
      <div className="mt-5 flex flex-col gap-3">
        <input value={rate} onChange={(x) => setRate(x.target.value)} inputMode="decimal" placeholder={f.t("wages.ratePh")} className={field} aria-label={f.t("wages.rateAria")} />
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button key={k} type="button" onClick={() => setKind(k)} className={`rounded-full px-4 py-2 text-[15px] font-semibold ${kind === k ? "bg-ink text-paper" : "bg-fill text-ink"}`}>
              {f.kind(k)}
            </button>
          ))}
        </div>
        <input value={hpw} onChange={(x) => setHpw(x.target.value)} inputMode="numeric" placeholder={f.t("wages.hpwPh")} className={field} aria-label={f.t("wages.hpw")} />
        <DateInput value={start} onChange={(x) => setStart(x.target.value)}  className={field} aria-label={f.t("wages.start")} />
      </div>
      {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
      <div className="mt-6 flex flex-col gap-2">
        <button type="button" disabled={busy} onClick={() => void save("angebot")} className="w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
          {f.t("wages.sendToSign", { name: line.name.split(" ")[0] })}
        </button>
        <button type="button" disabled={busy} onClick={() => void save("manuell")} className="w-full rounded-full bg-fill py-3 text-[16px] font-semibold text-ink disabled:opacity-50">
          {f.t("wages.onPaper")}
        </button>
        <button type="button" onClick={onBack} className="w-full py-2 text-[15px] font-semibold text-soft">
          {f.t("wages.backToWage")}
        </button>
      </div>
      </>
      )}
    </div>
  );
}

/* ── Eigene Einkünfte ────────────────────────────────────────────────── */

function MyEarnings({ className, lines, employment, reload }: { className: string; lines: Line[]; employment: Employment | null; reload: () => Promise<void> | void }) {
  const f = useFmt();
  const [open, setOpen] = useState<Line | null>(null);
  const [sign, setSign] = useState(false);
  const now = lines[0];
  const paidYear = lines.filter((l) => l.status === "ausgezahlt").reduce((s, l) => s + (l.amount || 0), 0);

  return (
    <div className={className}>
      <Protection only="open" />
      {employment?.status === "angeboten" && (
        <button type="button" onClick={() => setSign(true)} className="tile-blue mb-5 flex w-full items-center gap-4 rounded-card p-5 text-left">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons3d/vertrag.png" alt="" aria-hidden className="h-12 w-12 shrink-0 object-contain" />
          <span className="min-w-0 flex-1">
            <span className="block text-[17px] font-bold">{f.t("wages.contractWaitsYou")}</span>
            <span className="tile-sub mt-0.5 block text-[15px] font-semibold">
              {f.t("wages.offerLine", { rate: f.euro(employment.hourlyRate), kind: f.kind(employment.kind) })}
            </span>
          </span>
        </button>
      )}

      {now && (
        <div>
          <p className="text-[15px] font-semibold text-soft">{f.t("wages.gross", { month: f.monthName(now.month) })}</p>
          {now.amount !== null && <p className="mt-1 text-[40px] font-bold leading-none tabular-nums tracking-tight">{f.euro(now.amount)}</p>}
          <p className="mt-2 text-[15px] font-semibold text-soft">
            {now.amount === null
              ? f.t("wages.onceContract")
              : `${f.t("wages.hoursApproved", { hours: f.hours(now.minutes) })}${now.shiftsOpen > 0 ? f.t(now.shiftsOpen === 1 ? "wages.oneShiftWaits" : "wages.nShiftsWait", { n: now.shiftsOpen }) : ""}`}
          </p>
        </div>
      )}

      <ul className="mt-6 flex flex-col gap-2">
        {lines.map((l) => (
          <li key={l.month}>
            <button type="button" onClick={() => setOpen(l)} className="block w-full rounded-card bg-fill px-5 py-4 text-left transition hover:opacity-90">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[16px] font-semibold">{f.monthName(l.month)}</span>
                {l.amount !== null && l.shifts > 0 && <span className="shrink-0 text-[17px] font-bold tabular-nums">{f.euro(l.amount)}</span>}
              </span>
              <span className="mt-1.5 flex items-center justify-between gap-3">
                <span className="min-w-0 text-[14px] font-medium text-soft">{l.shifts > 0 ? `${f.hours(l.minutes)}, ${f.t(l.shifts === 1 ? "wages.oneShift" : "wages.nShifts", { n: l.shifts })}` : f.t("wages.noApprovedTimes")}</span>
                {(l.shifts > 0 || l.record) && <Chip status={l.status} />}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {paidYear > 0 && <p className="mt-4 text-[15px] font-semibold text-soft">{f.t("wages.paidSixMonths", { amount: f.euro(paidYear) })}</p>}

      <div className="mt-6 rounded-card bg-fill px-5 py-4">
        <p className="text-[16px] font-semibold">{f.t("wages.yourContract")}</p>
        <p className="mt-1 text-[15px] font-medium text-soft">
          {employment ? f.t("wages.contractLine", { rate: f.euro(employment.hourlyRate), kind: f.kind(employment.kind), state: contractWord(f, employment) }) : f.t("wages.noContract")}
        </p>
        {employment && (
          <a href="/api/wages/pdf?kind=employment" download className="docs-link mt-3">
            {f.t("wages.asPdf")}
          </a>
        )}
      </div>
      <p className="mt-4 text-[14px] font-medium text-soft">{f.t("wages.workerNote")}</p>
      <Protection only="rest" />

      <Sheet open={!!open} onClose={() => setOpen(null)} label={open ? f.monthName(open.month) : f.t("wages.month")}>
        {open && (
          <div className="pb-4">
            {open.amount !== null && <p className="text-[36px] font-bold leading-none tabular-nums tracking-tight">{f.euro(open.amount)}</p>}
            <div className="mt-5 rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
              <Row k={f.t("wages.state")} v={f.status(open.status)} />
              <Row k={f.t("wages.times")} v={f.t("wages.timesFrom", { hours: f.hours(open.minutes), n: open.shifts })} />
              {open.hourlyRate ? <Row k={f.t("wages.rate")} v={f.euro(open.hourlyRate)} /> : null}
              {open.record && <Row k={f.t("wages.status.freigegeben")} v={`${f.day(open.record.approvedAt)}, ${open.record.approvedByName}`} />}
              {open.record?.paidAt && <Row k={f.t("wages.status.ausgezahlt")} v={`${f.day(open.record.paidAt)}, ${f.method(open.record.method || "ueberweisung")}`} />}
              {open.record?.reference && <Row k={f.t("wages.purpose")} v={open.record.reference} />}
              {open.record && <Row k={f.t("wages.checksum")} v={open.record.proofDigest.slice(0, 12)} mono />}
            </div>
            <p className="mt-3 text-[14px] font-medium text-soft">{f.t("wages.checksumNote")}</p>
            <a
              href={`/api/wages/pdf?month=${open.month}`}
              download
              className="mt-5 flex w-full items-center justify-center rounded-full bg-ink py-3 text-[16px] font-semibold text-paper"
            >
              {f.t("wages.slipPdf")}
            </a>
          </div>
        )}
      </Sheet>

      <SignSheet open={sign} employment={employment} onClose={() => setSign(false)} onSigned={async () => { setSign(false); await reload(); }} />
    </div>
  );
}

function SignSheet({ open, employment, onClose, onSigned }: { open: boolean; employment: Employment | null; onClose: () => void; onSigned: () => Promise<void> }) {
  const f = useFmt();
  const [name, setName] = useState("");
  const [ok, setOk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!employment) return null;
  const e = employment;
  const sign = async () => {
    setBusy(true);
    setError("");
    const r = await post("/api/employment", { action: "sign", name }, f.t);
    setBusy(false);
    if (!r.ok) setError(r.error || "");
    else await onSigned();
  };
  return (
    <Sheet open={open} onClose={onClose} label={f.t("wages.employmentContract")}>
      <div className="pb-4">
        <div className="rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
          <Row k={f.t("wages.rate")} v={f.euro(e.hourlyRate)} />
          <Row k={f.t("wages.kindLabel")} v={f.kind(e.kind)} />
          {e.hoursPerWeek ? <Row k={f.t("wages.hpw")} v={String(e.hoursPerWeek)} /> : null}
          {e.startDate ? <Row k={f.t("wages.start")} v={f.day(`${e.startDate}T12:00:00`)} /> : null}
          <Row k={f.t("wages.offeredBy")} v={`${e.byName}, ${f.day(e.at)}`} />
        </div>
        <p className="mt-4 text-[15px] font-medium text-soft">
          {f.t("wages.signNote")}
        </p>
        <input
          value={name}
          onChange={(x) => setName(x.target.value)}
          placeholder={f.t("wages.fullName")}
          autoComplete="name"
          className="mt-4 h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft focus:ring-2 focus:ring-ink/30"
        />
        <label className="mt-3 flex items-center gap-3 text-[15px] font-semibold">
          <input type="checkbox" checked={ok} onChange={(x) => setOk(x.target.checked)} className="h-5 w-5 accent-current" />
          {f.t("wages.readTerms")}
        </label>
        {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
        <button type="button" disabled={busy || !ok || name.trim().length < 3} onClick={() => void sign()} className="mt-5 w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50">
          {f.t("wages.signContract")}
        </button>
      </div>
    </Sheet>
  );
}
