"use client";

import { useCallback, useEffect, useState } from "react";
import Sheet from "./Sheet";
import { DateInput } from "./TimeField";
import { useT } from "@/lib/i18n/client";
import type { Amendment } from "@/lib/amendments";
import type { CheckedShift, WageTermsView } from "@/lib/protection";
import type { CheckPoint } from "@/lib/shift-check";

/**
 * Lohn und Zeiten geschützt (Stefan, 16.12.2026). Unter „Löhne" und
 * „Verdienst": offene Vertragsänderungen, was die Prüfung bemerkt hat und
 * das Protokoll. Der Lohn selbst hat nirgends ein Eingabefeld mehr, er
 * ändert sich nur über AmendForm und die Zustimmung der Person.
 */
type LogLine = { no: number; at: string; text: string; by: string; sum: string };
type Data = {
  role: "lead" | "member";
  name: string;
  chain: { ok: boolean; count: number; since: string | null };
  changes: Amendment[];
  shifts: CheckedShift[];
  log: LogLine[];
  terms?: WageTermsView;
  checked?: number;
};

const KINDS = ["Minijob", "Teilzeit", "Vollzeit", "Aushilfe"];
const field = "h-12 w-full rounded-full bg-fill px-5 text-[16px] font-semibold outline-none placeholder:text-soft focus:ring-2 focus:ring-ink/30";
const main = "w-full rounded-full bg-ink py-3 text-[16px] font-semibold text-paper disabled:opacity-50";
const quiet = "w-full py-2 text-[15px] font-semibold text-soft disabled:opacity-50";

function usePretty() {
  const { t, locale } = useT();
  return {
    t,
    euro: (v: number) => v.toLocaleString(locale, { style: "currency", currency: "EUR" }),
    day: (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00` : iso).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric" }),
    short: (iso: string) => new Date(iso).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }),
    kind: (k: string) => { const hit = KINDS.find((x) => x.toLowerCase() === k.toLowerCase()); return hit ? t(`wages.kind.${hit}`) : k; },
    point: (p: CheckPoint) => t(`prot.c.${p.code}`, { n: p.n !== undefined ? (p.n >= 1000 && p.code.startsWith("ort") ? `${(p.n / 1000).toLocaleString(locale, { maximumFractionDigits: 1 })} km` : p.code.startsWith("ort") ? `${p.n} m` : String(p.n)) : "", name: p.name || "" }),
  };
}

async function send(body: unknown, fail: string): Promise<string> {
  const r = await fetch("/api/protection", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
  if (r?.ok) return "";
  const d = r ? await r.json().catch(() => ({})) : {};
  return d.error || fail;
}

function Was({ a }: { a: Amendment }) {
  const f = usePretty();
  const rows: [string, string, string][] = [[f.t("wages.rate"), f.euro(a.before.hourlyRate), f.euro(a.after.hourlyRate)]];
  if (f.kind(a.before.kind) !== f.kind(a.after.kind)) rows.push([f.t("wages.kindLabel"), f.kind(a.before.kind), f.kind(a.after.kind)]);
  if ((a.before.hoursPerWeek || 0) !== (a.after.hoursPerWeek || 0)) rows.push([f.t("wages.hpw"), a.before.hoursPerWeek ? String(a.before.hoursPerWeek) : "–", a.after.hoursPerWeek ? String(a.after.hoursPerWeek) : "–"]);
  return (
    <dl className="rounded-[22px] bg-fill px-5 py-4 text-[15px] font-medium leading-relaxed">
      {rows.map(([k, was, now]) => (
        <div key={k} className="flex items-baseline justify-between gap-4 py-1">
          <dt className="shrink-0 text-soft">{k}</dt>
          <dd className="text-right font-semibold tabular-nums"><span className="text-soft line-through">{was}</span> <span className="ml-1.5">{now}</span></dd>
        </div>
      ))}
      <div className="flex justify-between gap-4 py-1"><dt className="text-soft">{f.t("prot.from")}</dt><dd className="text-right font-semibold">{f.day(a.from)}</dd></div>
      <div className="flex justify-between gap-4 py-1"><dt className="shrink-0 text-soft">{f.t("prot.reason")}</dt><dd className="text-right font-semibold">{a.reason}</dd></div>
    </dl>
  );
}

/** Die Leitung schlägt vor. Gültig wird es erst mit der Zustimmung. */
export function AmendForm({ email, name, rate, kind, hoursPerWeek, onDone, onBack }: { email: string; name: string; rate: number; kind?: string; hoursPerWeek?: number; onDone: () => void | Promise<void>; onBack?: () => void }) {
  const f = usePretty();
  const first = name.split(" ")[0];
  const firstOfNext = (() => { const d = new Date(); const n = new Date(d.getFullYear(), d.getMonth() + 1, 1); return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-01`; })();
  const [v, setV] = useState("");
  const [k, setK] = useState(KINDS.find((x) => x.toLowerCase() === (kind || "").toLowerCase()) || "");
  const [week, setWeek] = useState(hoursPerWeek ? String(hoursPerWeek) : "");
  const [from, setFrom] = useState(firstOfNext);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const save = async () => {
    setBusy(true);
    const e = await send({ action: "propose", email, hourlyRate: v.trim() || rate, kind: k || undefined, hoursPerWeek: week, from, reason }, f.t("wages.failed"));
    setBusy(false);
    setError(e);
    if (!e) { setSent(true); window.dispatchEvent(new Event("schifta:protection")); }
  };
  if (sent)
    return (
      <div className="pb-4">
        <p className="pr-12 text-[22px] font-extrabold leading-tight tracking-tight">{f.t("prot.sentTitle", { name: first })}</p>
        <p className="mt-2 text-[16px] font-medium text-soft">{f.t("prot.sentText", { rate: f.euro(rate) })}</p>
        <button type="button" onClick={() => void onDone()} className={`mt-6 ${main}`}>{f.t("prot.done")}</button>
      </div>
    );
  return (
    <div className="pb-4">
      <p className="pr-12 text-[22px] font-extrabold leading-tight tracking-tight">{f.t("prot.amendTitle")}</p>
      <p className="mt-2 text-[15px] font-medium text-soft">{f.t("prot.amendText", { name: first, rate: f.euro(rate) })}</p>
      <div className="mt-5 flex flex-col gap-3">
        <input value={v} onChange={(e) => setV(e.target.value)} inputMode="decimal" placeholder={f.t("prot.newRate", { rate: f.euro(rate) })} aria-label={f.t("wages.rateAria")} className={field} />
        <div className="flex flex-wrap gap-2">
          {KINDS.map((x) => (
            <button key={x} type="button" onClick={() => setK(x)} className={`rounded-full px-4 py-2 text-[15px] font-semibold ${k === x ? "bg-ink text-paper" : "bg-fill text-ink"}`}>{f.kind(x)}</button>
          ))}
        </div>
        <input value={week} onChange={(e) => setWeek(e.target.value)} inputMode="numeric" placeholder={f.t("wages.hpwPh")} aria-label={f.t("wages.hpw")} className={field} />
        <p className="px-1 pt-1 text-[15px] font-semibold">{f.t("prot.from")}</p>
        <DateInput value={from} onChange={(e) => setFrom(e.target.value)} className={field} aria-label={f.t("prot.from")} />
        <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder={f.t("prot.reasonPh")} aria-label={f.t("prot.reason")} className={field} />
      </div>
      {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
      <div className="mt-6 flex flex-col gap-2">
        <button type="button" disabled={busy || reason.trim().length < 3} onClick={() => void save()} className={main}>{f.t("prot.send", { name: first })}</button>
        {onBack && <button type="button" onClick={onBack} className={quiet}>{f.t("wages.backToWage")}</button>}
      </div>
    </div>
  );
}

function AnswerSheet({ a, name, onClose, onDone }: { a: Amendment | null; name: string; onClose: () => void; onDone: () => void }) {
  const f = usePretty();
  const [typed, setTyped] = useState("");
  const [no, setNo] = useState(false);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { setTyped(""); setNo(false); setWhy(""); setError(""); }, [a]);
  const go = async (body: Record<string, unknown>) => {
    setBusy(true);
    const e = await send({ ...body, id: a?.id }, f.t("wages.failed"));
    setBusy(false);
    setError(e);
    if (!e) onDone();
  };
  return (
    <Sheet open={!!a} onClose={onClose} label={f.t("prot.amendTitle")}>
      {a && (
        <div className="pb-4">
          <p className="pr-12 text-[22px] font-extrabold leading-tight tracking-tight">{f.t("prot.answerTitle")}</p>
          <p className="mb-4 mt-2 text-[15px] font-medium text-soft">{f.t("prot.answerText", { name: a.byName })}</p>
          <Was a={a} />
          {a.belowMinimum && <p className="mt-3 text-[15px] font-semibold text-danger">{f.t("prot.belowMin", { rate: f.euro(a.belowMinimum) })}</p>}
          <a href={`/api/wages/pdf?kind=change&id=${a.id}`} download className="docs-link mt-3">{f.t("wages.asPdf")}</a>
          {no ? (
            <>
              <input value={why} onChange={(e) => setWhy(e.target.value)} placeholder={f.t("prot.whyPh")} aria-label={f.t("prot.whyPh")} className={`mt-5 ${field}`} />
              {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
              <button type="button" disabled={busy} onClick={() => void go({ action: "decline", comment: why })} className={`mt-5 ${main}`}>{f.t("prot.decline")}</button>
              <button type="button" onClick={() => setNo(false)} className={quiet}>{f.t("prot.back")}</button>
            </>
          ) : (
            <>
              <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder={f.t("prot.namePh", { name })} aria-label={f.t("wages.fullName")} autoComplete="name" className={`mt-5 ${field}`} />
              {error && <p className="mt-3 text-[15px] font-semibold text-danger">{error}</p>}
              <button type="button" disabled={busy || typed.trim().length < 3} onClick={() => void go({ action: "accept", name: typed })} className={`mt-5 ${main}`}>{f.t("prot.accept")}</button>
              <button type="button" onClick={() => setNo(true)} className={quiet}>{f.t("prot.decline")}</button>
            </>
          )}
        </div>
      )}
    </Sheet>
  );
}

function ShiftRow({ s, lead, reload }: { s: CheckedShift; lead: boolean; reload: () => void }) {
  const f = usePretty();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const hints = s.check.points.filter((p) => p.level === "hinweis");
  const say = async () => {
    const e = await send({ action: "explain", shiftId: s.id, text }, f.t("wages.failed"));
    setError(e);
    if (!e) { setText(""); reload(); }
  };
  return (
    <li className="rounded-card bg-fill px-5 py-4">
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="flex w-full items-start justify-between gap-3 text-left">
        <span className="min-w-0">
          <span className="block truncate text-[16px] font-semibold">{lead ? s.name : s.label || f.t("prot.noPlace")}</span>
          <span className="block text-[14px] font-medium text-soft">{lead && s.label ? `${s.label}, ` : ""}{f.short(s.startAt)}</span>
          {!open && hints.length > 0 && <span className="mt-1 block text-[15px] font-semibold">{f.point(hints[0])}{hints.length > 1 ? f.t("prot.more", { n: hints.length - 1 }) : ""}</span>}
        </span>
        <span className={`shrink-0 rounded-full px-3 py-1 text-[14px] font-semibold ${hints.length ? "bg-paper text-ink" : "wage-chip-done"}`}>{f.t(hints.length ? "prot.look" : "prot.fits")}</span>
      </button>
      {open && (
        <div className="mt-3">
          <ul className="flex flex-col gap-1.5 text-[15px] font-medium">
            {s.check.points.map((p) => (
              <li key={p.code} className={p.level === "hinweis" ? "font-semibold" : "text-soft"}>{f.point(p)}</li>
            ))}
          </ul>
          {s.note && <p className="mt-3 text-[15px] font-semibold">{f.t("prot.said", { text: s.note.text })}</p>}
          {!lead && hints.length > 0 && !s.note && (
            <div className="mt-3 flex gap-2">
              <input value={text} onChange={(e) => setText(e.target.value)} placeholder={f.t("prot.explainPh")} aria-label={f.t("prot.explainPh")} className="h-11 min-w-0 flex-1 rounded-full bg-paper px-4 text-[16px] font-semibold outline-none placeholder:text-soft" />
              <button type="button" disabled={text.trim().length < 3} onClick={() => void say()} className="rounded-full bg-ink px-5 text-[15px] font-semibold text-paper disabled:opacity-50">{f.t("prot.sendShort")}</button>
            </div>
          )}
          {error && <p className="mt-2 text-[15px] font-semibold text-danger">{error}</p>}
        </div>
      )}
    </li>
  );
}

/** `only="open"`: nur was auf eine Antwort wartet, ganz oben bei der Person. */
export default function Protection({ only }: { only?: "open" | "rest" } = {}) {
  const f = usePretty();
  const [d, setD] = useState<Data | null>(null);
  const [answer, setAnswer] = useState<Amendment | null>(null);
  const [all, setAll] = useState(false);
  const load = useCallback(async () => {
    const r = await fetch("/api/protection", { cache: "no-store" }).catch(() => null);
    if (r?.ok) setD(await r.json());
  }, []);
  useEffect(() => {
    void load();
    const again = () => void load();
    window.addEventListener("schifta:protection", again);
    return () => window.removeEventListener("schifta:protection", again);
  }, [load]);
  if (!d) return null;
  const lead = d.role === "lead";
  const open = d.changes.filter((a) => a.status === "offen");
  const past = d.changes.filter((a) => a.status !== "offen").slice(0, 6);
  if (only === "open" && !open.length) return null;
  const shown = all ? d.shifts : d.shifts.slice(0, 4);
  const h = "mt-10 text-[22px] font-extrabold leading-tight tracking-tight";
  return (
    <section aria-label={f.t("prot.title")} className={only === "open" ? "mb-8" : undefined}>
      {only !== "rest" && open.length > 0 && (
        <>
          <h3 className={only ? "text-[22px] font-extrabold leading-tight tracking-tight" : h}>{f.t("prot.openTitle")}</h3>
          <ul className="mt-4 flex flex-col gap-2">
            {open.map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-fill px-5 py-4">
                <span className="min-w-0">
                  <span className="block text-[16px] font-semibold">{lead ? a.name : f.t("prot.forYou")}</span>
                  <span className="block text-[15px] font-medium text-soft">{f.t("prot.openLine", { before: f.euro(a.before.hourlyRate), after: f.euro(a.after.hourlyRate), day: f.day(a.from) })}</span>
                </span>
                {lead ? (
                  <button type="button" onClick={() => void send({ action: "withdraw", id: a.id }, "").then(load)} className="rounded-full bg-paper px-4 py-2 text-[15px] font-semibold">{f.t("prot.withdraw")}</button>
                ) : (
                  <button type="button" onClick={() => setAnswer(a)} className="rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-paper">{f.t("prot.view")}</button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {only !== "open" && <>
      <h3 className={h}>{f.t("prot.wageTitle")}</h3>
      <div className="mt-4 flex items-center gap-4 rounded-card bg-fill px-5 py-4">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons3d/vertrag.png" alt="" aria-hidden className="h-11 w-11 shrink-0 object-contain" />
        <div className="min-w-0 text-[15px] font-medium">
          <p className="text-[16px] font-semibold">{lead ? f.t("prot.wageLead") : d.terms?.rate ? f.t("prot.wageMine", { rate: f.euro(d.terms.rate) }) : f.t("prot.wageNone")}</p>
          <p className="mt-1 text-soft">{f.t(lead ? "prot.wageLeadSub" : "prot.wageMineSub")}</p>
          {d.terms?.next && <p className="mt-2 font-semibold">{f.t("prot.next", { day: f.day(d.terms.next.from), rate: f.euro(d.terms.next.hourlyRate) })}</p>}
        </div>
      </div>
      {past.length > 0 && (
        <ul className="mt-2 flex flex-col gap-2">
          {past.map((a) => (
            <li key={a.id} className="rounded-card bg-fill px-5 py-4">
              <span className="flex items-baseline justify-between gap-3">
                <span className="min-w-0 truncate text-[16px] font-semibold">{lead ? a.name : f.t("prot.openLineShort", { before: f.euro(a.before.hourlyRate), after: f.euro(a.after.hourlyRate) })}</span>
                <span className="shrink-0 text-[14px] font-semibold text-soft">{f.t(`prot.s.${a.status}`)}</span>
              </span>
              <span className="mt-1 block text-[14px] font-medium text-soft">{lead ? `${f.t("prot.openLine", { before: f.euro(a.before.hourlyRate), after: f.euro(a.after.hourlyRate), day: f.day(a.from) })}.` : f.t("prot.since", { day: f.day(a.from) })}{a.comment ? ` ${f.t("prot.said", { text: a.comment })}` : ""}</span>
              {a.status === "angenommen" && <a href={`/api/wages/pdf?kind=change&id=${a.id}${lead ? `&email=${encodeURIComponent(a.email)}` : ""}`} download className="docs-link mt-2">{f.t("wages.asPdf")}</a>}
            </li>
          ))}
        </ul>
      )}

      <h3 className={h}>{f.t("prot.timeTitle")}</h3>
      <p className="mt-2 text-[15px] font-medium text-soft">{f.t(lead ? "prot.timeLead" : "prot.timeMine")}</p>
      {shown.length > 0 ? (
        <ul className="mt-4 flex flex-col gap-2">{shown.map((s) => <ShiftRow key={s.id} s={s} lead={lead} reload={() => void load()} />)}</ul>
      ) : (
        <p className="mt-4 rounded-card bg-fill px-5 py-4 text-[15px] font-semibold">{lead && d.checked ? f.t("prot.allFit", { n: d.checked }) : f.t("prot.noShifts")}</p>
      )}
      {d.shifts.length > 4 && <button type="button" onClick={() => setAll(!all)} className={`mt-2 ${quiet}`}>{f.t(all ? "prot.less" : "prot.all", { n: d.shifts.length })}</button>}

      <h3 className={h}>{f.t("prot.logTitle")}</h3>
      <p className="mt-2 text-[15px] font-medium text-soft">{d.chain.ok && !d.chain.count ? f.t("prot.chainNew") : d.chain.ok ? f.t("prot.chainOk", { n: d.chain.count }) : f.t("prot.chainBad")}</p>
      {d.log.length > 0 && (
        <ol className="mt-4 flex flex-col gap-3 rounded-card bg-fill px-5 py-4">
          {d.log.slice(0, 6).map((e) => (
            <li key={e.no} className="text-[15px] font-medium">
              <span className="block">{e.text}</span>
              <span className="block text-[14px] text-soft">{f.short(e.at)}, {e.by}, {f.t("prot.no", { n: e.no })}</span>
            </li>
          ))}
        </ol>
      )}
      <p className="mt-4 text-[14px] font-medium text-soft">{f.t("prot.privacy")}</p>
      </>}
      <AnswerSheet a={answer} name={d.name} onClose={() => setAnswer(null)} onDone={() => { setAnswer(null); void load(); window.dispatchEvent(new Event("schifta:wages")); window.dispatchEvent(new Event("schifta:protection")); }} />
    </section>
  );
}
