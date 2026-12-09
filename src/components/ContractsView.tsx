"use client";

import { useEffect, useState } from "react";
import { formatEuro, type Contract } from "@/lib/types";

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-neutral-200 placeholder:text-neutral-400 focus:ring-2 focus:ring-neutral-900/70";

function dateLabel(iso?: string): string {
  if (!iso) return "";
  return new Date(`${iso}T12:00:00`).toLocaleDateString("de-DE", { day: "numeric", month: "short", year: "numeric" });
}

export default function ContractsView() {
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [client, setClient] = useState("");
  const [rate, setRate] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  async function load() {
    const res = await fetch("/api/contracts", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setContracts((await res.json()).contracts || []);
  }
  useEffect(() => {
    void load();
  }, []);

  async function create() {
    if (!client.trim() || !rate.trim()) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/contracts", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        client,
        hourlyRate: rate,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        note,
      }),
    }).catch(() => null);
    if (res?.ok) {
      setClient("");
      setRate("");
      setStartDate("");
      setEndDate("");
      setNote("");
      await load();
    } else {
      setHint("Bitte Kunde und gültigen Stundensatz angeben.");
    }
    setBusy(false);
  }

  async function remove(id: string) {
    setBusy(true);
    await fetch("/api/contracts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "delete" }),
    }).catch(() => undefined);
    await load();
    setBusy(false);
  }

  return (
    <section className="pb-16">
      <h2 className="text-lg font-semibold tracking-tight">Verträge</h2>
      <p className="mt-1 text-sm text-neutral-400">Kunden und Stundensätze — daraus entstehen deine Rechnungen.</p>

      <div className="mt-6 flex flex-col gap-2 rounded-[28px] bg-neutral-50 p-5">
        <input value={client} onChange={(e) => setClient(e.target.value)} placeholder="Kunde, z. B. Fitnessstudio Landshut" className={inputCls} />
        <div className="grid grid-cols-3 gap-2">
          <input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" placeholder="Satz €/Std." className={inputCls} aria-label="Stundensatz in Euro" />
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={inputCls} aria-label="Laufzeit von" />
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={inputCls} aria-label="Laufzeit bis" />
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz (optional)" className={inputCls} />
        <button
          onClick={create}
          disabled={busy || !client.trim() || !rate.trim()}
          className="mt-1 rounded-full bg-neutral-900 px-6 py-3 text-base font-semibold text-white transition hover:bg-neutral-700 disabled:opacity-50"
        >
          Vertrag anlegen
        </button>
        {hint && <p className="text-[13px] text-neutral-400">{hint}</p>}
      </div>

      {contracts.length === 0 ? (
        <p className="mt-6 text-sm text-neutral-400">Noch keine Verträge. Lege oben deinen ersten Kunden an.</p>
      ) : (
        <ul className="mt-6 flex flex-col gap-3">
          {contracts.map((c) => (
            <li key={c.id} className="rounded-3xl bg-neutral-50 px-5 py-4">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-semibold tracking-tight">{c.client}</span>
                <span className="font-semibold tabular-nums">{formatEuro(c.hourlyRate)} / Std.</span>
              </div>
              {(c.startDate || c.endDate || c.note) && (
                <p className="mt-1 text-sm text-neutral-500">
                  {c.startDate ? `ab ${dateLabel(c.startDate)}` : ""}
                  {c.endDate ? ` bis ${dateLabel(c.endDate)}` : ""}
                  {c.note ? ` · ${c.note}` : ""}
                </p>
              )}
              <button
                onClick={() => remove(c.id)}
                disabled={busy}
                className="mt-2 text-[13px] font-medium text-neutral-400 transition hover:text-red-600"
              >
                Entfernen
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
