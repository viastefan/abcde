"use client";

import { useEffect, useState } from "react";

/**
 * KI-Nutzung (Stefan, 13.12.2026 — „Nutzung von KI messen, siehe
 * Festag oder Claude"): Heute gegen das Tageskontingent als Balken mit
 * Rücksetzzeit, 30 Tage als ruhiger Verlauf, die Zahlen des Monats und
 * wofür die KI gebraucht wurde. Nur Zahlen aus /api/ai/usage.
 */

type Usage = {
  tarif: string;
  limit: number;
  today: { requests: number; tokens: number };
  resetInMin: number;
  month: { requests: number; calls: number; tokensIn: number; tokensOut: number; costCent: number };
  byKind: Record<string, number>;
  days: { day: string; requests: number; tokens: number }[];
};

const KIND_LABEL: Record<string, string> = {
  ask: "Fragen und Befehle",
  plan: "Plan-Vorschläge",
  nachtrag: "Nachträge prüfen",
  wunsch: "Änderungswünsche",
  beleg: "Belege lesen",
  sonst: "Sonstiges",
};

const nf = new Intl.NumberFormat("de-DE");
function compact(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString("de-DE", { maximumFractionDigits: 1 })} Mio.`;
  if (n >= 10_000) return `${Math.round(n / 1000)} Tsd.`;
  return nf.format(n);
}
function resetText(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `Neu ab Mitternacht, in ${h} Std. ${m} Min.` : `Neu ab Mitternacht, in ${m} Min.`;
}

export default function AiUsagePanel({ className = "" }: { className?: string }) {
  const [u, setU] = useState<Usage | null>(null);
  const [err, setErr] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/ai/usage", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => live && setU(d))
      .catch(() => live && setErr(true));
    return () => {
      live = false;
    };
  }, []);

  if (err) {
    return <p className={`${className} text-[15px] font-semibold text-soft`}>Die Nutzung siehst du als Leitung der Firma.</p>;
  }
  if (!u) {
    return (
      <div className={`${className} space-y-4`} aria-busy>
        <div className="h-[132px] animate-pulse rounded-card bg-fill" />
        <div className="h-[180px] animate-pulse rounded-card bg-fill" />
      </div>
    );
  }

  const pct = Math.min(100, Math.round((u.today.requests / Math.max(1, u.limit)) * 100));
  const max = Math.max(1, ...u.days.map((d) => d.requests));
  const kinds = Object.entries(u.byKind).filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const kindTotal = kinds.reduce((s, [, v]) => s + v, 0) || 1;
  const tokens = u.month.tokensIn + u.month.tokensOut;
  const near = pct >= 80;

  return (
    <div className={`${className} space-y-4`}>
      {/* Heute — wie die Nutzungs-Anzeige bei Claude. */}
      <section className="rounded-card bg-white p-5 card-soft">
        <div className="flex items-baseline justify-between gap-3">
          <h4 className="text-[18px] font-extrabold tracking-tight">Heute</h4>
          <p className="text-[15px] font-bold tabular-nums">
            {nf.format(u.today.requests)} <span className="text-soft">von {nf.format(u.limit)}</span>
          </p>
        </div>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-fill" role="meter" aria-valuenow={u.today.requests} aria-valuemin={0} aria-valuemax={u.limit} aria-label="KI-Anfragen heute">
          <div
            className="h-full rounded-full transition-[width] duration-700 ease-out"
            style={{ width: `${Math.max(pct, u.today.requests ? 3 : 0)}%`, background: near ? "var(--color-danger, #d9534f)" : "var(--color-live, #1a1916)" }}
          />
        </div>
        <p className="mt-2.5 text-[14px] font-semibold text-soft">
          {pct}% genutzt. {resetText(u.resetInMin)}
        </p>
      </section>

      {/* 30 Tage */}
      <section className="rounded-card bg-white p-5 card-soft">
        <h4 className="text-[18px] font-extrabold tracking-tight">Letzte 30 Tage</h4>
        <div className="mt-4 flex h-[92px] items-end gap-[3px]" aria-hidden>
          {u.days.map((d, i) => {
            const h = d.requests ? Math.max(6, Math.round((d.requests / max) * 92)) : 3;
            const isToday = i === u.days.length - 1;
            return (
              <div
                key={d.day}
                title={`${new Date(d.day + "T12:00:00").toLocaleDateString("de-DE", { day: "numeric", month: "short" })}: ${d.requests} Anfragen`}
                className={`flex-1 rounded-[3px] ${isToday ? "bg-live" : d.requests ? "bg-ink/70" : "bg-fill"}`}
                style={{ height: h }}
              />
            );
          })}
        </div>
        <div className="mt-5 grid grid-cols-3 gap-2.5">
          {[
            { v: compact(u.month.requests), t: "Anfragen" },
            { v: compact(tokens), t: "Tokens" },
            { v: `${(u.month.costCent / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`, t: "Rechenwert" },
          ].map((x) => (
            <div key={x.t} className="min-w-0 rounded-[18px] bg-fill px-3 py-3">
              <p className="whitespace-nowrap text-[17px] font-extrabold tabular-nums tracking-tight sm:text-[19px]">{x.v}</p>
              <p className="text-[14px] font-semibold text-soft">{x.t}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[14px] font-semibold text-soft">Im Tarif enthalten. Der Rechenwert zeigt nur, was die KI im Hintergrund kostet.</p>
      </section>

      {/* Wofür */}
      <section className="rounded-card bg-white p-5 card-soft">
        <h4 className="text-[18px] font-extrabold tracking-tight">Wofür die KI arbeitet</h4>
        {kinds.length === 0 ? (
          <p className="mt-2 text-[15px] font-semibold text-soft">Noch keine Nutzung in den letzten 30 Tagen.</p>
        ) : (
          <ul className="mt-3 space-y-3">
            {kinds.map(([k, v]) => (
              <li key={k}>
                <div className="flex items-baseline justify-between gap-3 text-[15px] font-bold">
                  <span>{KIND_LABEL[k] || k}</span>
                  <span className="tabular-nums text-soft">{nf.format(v)}</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-fill">
                  <div className="h-full rounded-full bg-ink/75" style={{ width: `${Math.max(4, Math.round((v / kindTotal) * 100))}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
