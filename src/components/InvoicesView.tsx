"use client";

import { useEffect, useMemo, useState } from "react";
import { formatEuro, type Contract, type Invoice, type InvoiceStatus } from "@/lib/types";
import PageHero from "./PageHero";
import { DateInput } from "./TimeField";

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70";

const STATUS_LABEL: Record<InvoiceStatus, string> = {
  draft: "Entwurf",
  open: "Offen",
  paid: "Bezahlt",
};

function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function monthRange(): { from: string; to: string } {
  const now = new Date();
  const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
  return { from, to: localDate(now) };
}

function dateLabel(iso: string): string {
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" });
}

export default function InvoicesView() {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [contractId, setContractId] = useState("");
  const [from, setFrom] = useState(monthRange().from);
  const [to, setTo] = useState(monthRange().to);
  const [exFrom, setExFrom] = useState(monthRange().from);
  const [exTo, setExTo] = useState(monthRange().to);
  const [sendTo, setSendTo] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  async function load() {
    const [cRes, iRes] = await Promise.all([
      fetch("/api/contracts", { cache: "no-store" }).catch(() => null),
      fetch("/api/invoices", { cache: "no-store" }).catch(() => null),
    ]);
    if (cRes?.ok) {
      const list: Contract[] = (await cRes.json()).contracts || [];
      setContracts(list);
      // Auswahl gültig halten: ersten Vertrag wählen, wenn keiner oder
      // ein inzwischen gelöschter ausgewählt ist.
      if (list.length && !list.some((c) => c.id === contractId)) setContractId(list[0].id);
      if (!list.length && contractId) setContractId("");
    }
    if (iRes?.ok) setInvoices((await iRes.json()).invoices || []);
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openInvoices = useMemo(() => invoices.filter((i) => i.status === "open"), [invoices]);
  const openTotal = openInvoices.reduce((sum, i) => sum + i.totalGross, 0);
  const paidTotal = invoices.filter((i) => i.status === "paid").reduce((sum, i) => sum + i.totalGross, 0);

  // Rechnungs-Erinnerung (Automation 9.5): Hinweis an den Admin bei
  // Rechnungen, die seit über 14 Tagen offen sind — nur in der App,
  // an Kunden geht nie etwas ohne ausdrückliche Freigabe raus.
  const [reminderOn, setReminderOn] = useState(false);
  useEffect(() => {
    void (async () => {
      const res = await fetch("/api/automations", { cache: "no-store" }).catch(() => null);
      if (res?.ok) setReminderOn(((await res.json()).automations?.invoiceReminder as boolean) === true);
    })();
  }, []);
  const overdueInvoices = useMemo(
    () =>
      reminderOn
        ? openInvoices.filter((i) => Date.now() - new Date(i.createdAt).getTime() > 14 * 24 * 3600_000)
        : [],
    [openInvoices, reminderOn],
  );

  async function generate() {
    if (!contractId) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/invoices", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contractId, from, to }),
    }).catch(() => null);
    if (res?.ok) {
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Fehlgeschlagen.");
    }
    setBusy(false);
  }

  async function patch(id: string, body: Record<string, unknown>) {
    setBusy(true);
    await fetch("/api/invoices", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...body }),
    }).catch(() => undefined);
    await load();
    setBusy(false);
  }

  async function send(id: string) {
    const toAddr = (sendTo[id] || "").trim();
    if (!toAddr) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/invoices/send", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, to: toAddr }),
    }).catch(() => null);
    if (res?.ok) {
      await load();
    } else {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Versand fehlgeschlagen.");
    }
    setBusy(false);
  }

  const exportHref = (format: string) =>
    `/api/export?format=${format}&from=${exFrom}&to=${exTo}`;

  return (
    <section>
      {invoices.length === 0 && (
        <PageHero icon="rechnung" title={contracts.length === 0 ? "Erst der Vertrag, dann die Rechnung" : "Deine erste Rechnung"} text={contracts.length === 0 ? "Aus dem Vertrag kommen Stundensatz und Kunde. Danach entsteht jede Rechnung aus den freigegebenen Zeiten." : "Vertrag und Zeitraum wählen, den Rest rechnet Schifta aus den freigegebenen Zeiten."}>
          {contracts.length === 0 && <button type="button" onClick={() => window.dispatchEvent(new CustomEvent("schifta:go", { detail: { section: "contracts" } }))}>Vertrag anlegen</button>}
        </PageHero>
      )}
      {invoices.length > 0 && (
        <div className="kpi-row">
          <div className="kpi is-hero">
            <span className="kpi-n">{formatEuro(openTotal)}</span>
            <span className="kpi-l">{openInvoices.length === 1 ? "1 Rechnung offen" : `${openInvoices.length} Rechnungen offen`}</span>
          </div>
          <div className="kpi">
            <span className="kpi-n">{formatEuro(paidTotal)}</span>
            <span className="kpi-l">bezahlt</span>
          </div>
          <div className={`kpi ${overdueInvoices.length ? "is-alert" : ""}`}>
            <span className="kpi-n">{overdueInvoices.length}</span>
            <span className="kpi-l">über 14 Tage offen</span>
          </div>
        </div>
      )}

      {overdueInvoices.length > 0 && (
        <p className="mt-3 rounded-card px-5 py-4 text-sm leading-[1.5] text-soft ring-1 ring-line">
          Erinnerung: {overdueInvoices.map((i) => i.number).join(", ")} seit über 14 Tagen offen — Versand nur manuell.
        </p>
      )}

      <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-4">
      <div className="mt-6 flex flex-col gap-2 rounded-card p-5 ring-1 ring-line">
        <h3 className="text-base font-semibold tracking-tight">Rechnung erstellen</h3>
        {contracts.length === 0 ? (
          <p className="text-[16px] font-semibold text-soft">Sobald ein Vertrag da ist.</p>
        ) : (
          <>
            <select value={contractId} onChange={(e) => setContractId(e.target.value)} className={inputCls} aria-label="Vertrag">
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.client} — {formatEuro(c.hourlyRate)} / Std.
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <DateInput  value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} aria-label="Zeitraum von" />
              <DateInput  value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} aria-label="Zeitraum bis" />
            </div>
            <button
              onClick={generate}
              disabled={busy || !contractId}
              className="mt-1 rounded-full bg-ink px-6 py-3 text-base font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
            >
              Erstellen
            </button>
          </>
        )}
        {hint && <p className="text-[14px] text-soft">{hint}</p>}
      </div>

      <div className="mt-4 flex flex-col gap-2 rounded-card p-5 ring-1 ring-line lg:mt-6">
        <h3 className="text-base font-semibold tracking-tight">Zeiten exportieren</h3>
        <div className="grid grid-cols-2 gap-2">
          <DateInput  value={exFrom} onChange={(e) => setExFrom(e.target.value)} className={inputCls} aria-label="Export von" />
          <DateInput  value={exTo} onChange={(e) => setExTo(e.target.value)} className={inputCls} aria-label="Export bis" />
        </div>
        <div className="flex gap-2">
          <a href={exportHref("csv")} className="flex-1 whitespace-nowrap rounded-full bg-white px-4 py-2.5 text-center text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
            CSV
          </a>
          <a href={exportHref("pdf")} className="flex-1 whitespace-nowrap rounded-full bg-white px-4 py-2.5 text-center text-sm font-semibold ring-1 ring-line transition hover:bg-fill">
            PDF
          </a>
        </div>
      </div>
      </div>

      {invoices.length === 0 ? (
        null
      ) : (
        <ul className="mt-6 flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start">
          {invoices.map((inv) => (
            <li key={inv.id} className="rounded-card px-5 py-4 ring-1 ring-line">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold tracking-tight">{inv.number}</span>
                <span className="font-semibold tabular-nums">{formatEuro(inv.totalGross)}</span>
              </div>
              <p className="mt-1 text-sm text-soft">
                {inv.client} · {dateLabel(inv.periodFrom)} – {dateLabel(inv.periodTo)} · {inv.items.length} Positionen ·{" "}
                <span className={inv.status === "open" ? "font-semibold text-ink" : ""}>{STATUS_LABEL[inv.status]}</span>
                {inv.sentTo ? ` · gesendet an ${inv.sentTo}` : ""}
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <a
                  href={`/api/invoices/pdf?id=${inv.id}`}
                  className="rounded-full bg-white px-4 py-2 text-[14px] font-semibold ring-1 ring-line transition hover:bg-fill"
                >
                  PDF
                </a>
                {(Object.keys(STATUS_LABEL) as InvoiceStatus[])
                  .filter((s) => s !== inv.status)
                  .map((s) => (
                    <button
                      key={s}
                      onClick={() => patch(inv.id, { action: "status", status: s })}
                      disabled={busy}
                      className="rounded-full bg-white px-4 py-2 text-[14px] font-medium ring-1 ring-line transition hover:bg-fill"
                    >
                      {STATUS_LABEL[s]}
                    </button>
                  ))}
                <button
                  onClick={() => patch(inv.id, { action: "delete" })}
                  disabled={busy}
                  className="ml-auto px-2 py-2 text-[14px] font-medium text-faint transition hover:text-danger"
                >
                  Löschen
                </button>
              </div>
              <div className="mt-3 flex gap-2">
                <input
                  value={sendTo[inv.id] || ""}
                  onChange={(e) => setSendTo((prev) => ({ ...prev, [inv.id]: e.target.value }))}
                  placeholder="E-Mail"
                  inputMode="email"
                  className="min-w-0 flex-1 rounded-2xl bg-white px-4 py-2.5 text-sm outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-ink/70"
                />
                <button
                  onClick={() => send(inv.id)}
                  disabled={busy || !(sendTo[inv.id] || "").trim()}
                  className="rounded-full bg-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
                >
                  Senden
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
