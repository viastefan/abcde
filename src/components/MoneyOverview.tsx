"use client";

import { useCallback, useEffect, useState } from "react";
import { formatEuro } from "@/lib/types";

/**
 * Geld-Übersicht (Bündel 8): offene / überfällige / bezahlte
 * Rechnungen als ruhige Summen — gesamt, je Monat, je Kunde.
 * Überfällig zählt nur mit gesetztem Zahlungsziel. Eine
 * Aufschlüsselung je Objekt gibt es nicht (Rechnungen führen
 * kein Objekt) — das wird nicht erfunden, nur benannt.
 */

type Money = {
  totals: {
    openCount: number;
    openSum: number;
    overdueCount: number;
    overdueSum: number;
    paidCount: number;
    paidSum: number;
    draftCount: number;
    draftSum: number;
  };
  byMonth: { month: string; open: number; paid: number; overdue: number }[];
  byClient: { client: string; open: number; paid: number; overdue: number; count: number }[];
  openInvoices: {
    id: string;
    number: string;
    client: string;
    totalGross: number;
    createdAt: string;
    dueDate: string | null;
    overdue: boolean;
  }[];
};

function monthLabel(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return new Date(y, (mo || 1) - 1, 1).toLocaleDateString("de-DE", { month: "short", year: "numeric" });
}
function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

export default function MoneyOverview() {
  const [money, setMoney] = useState<Money | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/money", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setMoney(await res.json());
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function setDueDate(id: string, dueDate: string) {
    setBusy(true);
    await fetch("/api/invoices", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "dueDate", dueDate: dueDate || null }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  if (!money) return null;
  const t = money.totals;
  if (t.openCount + t.paidCount + t.draftCount === 0) {
    return (
      <div className="mt-8">
        <p className="text-[15px] font-semibold">Geld</p>
        <p className="mt-2 text-sm text-faint">Noch keine Rechnungen.</p>
      </div>
    );
  }

  return (
    <div className="mt-8">
      <p className="text-[15px] font-semibold">Geld</p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <div className="rounded-card bg-white p-3.5 ring-1 ring-line">
          <p className="text-[20px] font-bold leading-none tabular-nums tracking-tight">{formatEuro(t.openSum)}</p>
          <p className="mt-1.5 text-[12px] text-faint">Offen · {t.openCount}</p>
        </div>
        <div className="rounded-card bg-white p-3.5 ring-1 ring-line">
          <p className={`text-[20px] font-bold leading-none tabular-nums tracking-tight ${t.overdueCount ? "text-danger" : ""}`}>
            {formatEuro(t.overdueSum)}
          </p>
          <p className="mt-1.5 text-[12px] text-faint">Überfällig · {t.overdueCount}</p>
        </div>
        <div className="rounded-card bg-white p-3.5 ring-1 ring-line">
          <p className="text-[20px] font-bold leading-none tabular-nums tracking-tight">{formatEuro(t.paidSum)}</p>
          <p className="mt-1.5 text-[12px] text-faint">Bezahlt · {t.paidCount}</p>
        </div>
      </div>

      {money.openInvoices.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {money.openInvoices.map((inv) => (
            <li key={inv.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-divider py-2.5">
              <span className="min-w-0 text-[14px]">
                <strong>{inv.number}</strong> · {inv.client} · {formatEuro(inv.totalGross)}
                {inv.overdue && <span className="ml-2 font-semibold text-danger">Überfällig</span>}
              </span>
              <label className="flex items-center gap-1.5 text-[12px] text-faint">
                Ziel
                <input
                  type="date"
                  value={inv.dueDate || ""}
                  disabled={busy}
                  onChange={(e) => void setDueDate(inv.id, e.target.value)}
                  className="rounded-lg bg-fill px-2 py-1 text-[13px] text-ink outline-none focus:ring-2 focus:ring-ink/70"
                  aria-label={`Zahlungsziel für ${inv.number}`}
                />
              </label>
            </li>
          ))}
        </ul>
      )}

      {money.byMonth.length > 0 && (
        <ul className="mt-3 flex flex-col">
          {money.byMonth.slice(0, 6).map((m) => (
            <li key={m.month} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-divider py-2.5">
              <span className="text-[14px] font-semibold">{monthLabel(m.month)}</span>
              <span className="text-[13px] text-soft">
                Offen {formatEuro(m.open)} · Bezahlt {formatEuro(m.paid)}
                {m.overdue > 0 && <span className="font-semibold text-danger"> · Überfällig {formatEuro(m.overdue)}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      {money.byClient.length > 0 && (
        <ul className="mt-1 flex flex-col">
          {money.byClient.slice(0, 8).map((c) => (
            <li key={c.client} className="flex flex-wrap items-baseline justify-between gap-2 border-b border-divider py-2.5">
              <span className="text-[14px]">{c.client}</span>
              <span className="text-[13px] text-soft">
                Offen {formatEuro(c.open)} · Bezahlt {formatEuro(c.paid)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-2 text-[12px] text-faint">Je Objekt nicht aufschlüsselbar — Rechnungen führen kein Objekt.</p>
    </div>
  );
}
