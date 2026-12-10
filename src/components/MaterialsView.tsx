"use client";

import { useCallback, useEffect, useState } from "react";
import { MATERIAL_STATUS_LABELS, type MaterialOrder, type MaterialStatus } from "@/lib/types";

/**
 * Materialbestellung (Bündel 3): Arbeitskraft reicht ein, was fehlt
 * (Artikel + Menge als Freitext-Positionen) und sieht ihre
 * Bestellungen; der Admin sieht alle und setzt den Status
 * offen → bestellt → erledigt.
 */

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-primary/60";

const STATUS_CHIP: Record<MaterialStatus, string> = {
  offen: "bg-primary-faint text-primary",
  bestellt: "bg-secondary-soft text-secondary",
  erledigt: "bg-live/10 text-live",
};

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

export default function MaterialsView() {
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [isLead, setIsLead] = useState(false);
  const [orders, setOrders] = useState<MaterialOrder[]>([]);
  const [items, setItems] = useState<{ label: string; qty: string }[]>([{ label: "", qty: "" }]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/materials", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setHasCompany(Boolean(data.company));
    setIsLead(data.me?.role === "lead");
    setOrders(data.orders || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (hasCompany === null || !hasCompany) return null;

  async function submit() {
    const clean = items.filter((i) => i.label.trim());
    if (!clean.length) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items: clean, note: note.trim() || undefined }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Das hat nicht geklappt.");
      return;
    }
    setItems([{ label: "", qty: "" }]);
    setNote("");
    setHint("Bestellung ist raus — dein Admin sieht sie jetzt.");
    void load();
  }

  async function setStatus(id: string, status: MaterialStatus) {
    setBusy(true);
    await fetch("/api/materials", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "status", id, status }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  async function cancel(id: string) {
    setBusy(true);
    await fetch("/api/materials", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "cancel", id }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  return (
    <section>
      <h2 className="text-headline font-bold tracking-tight">Materialbestellung</h2>

      <div className="mt-5 rounded-card bg-white p-5 ring-1 ring-line">
        <h3 className="text-base font-semibold tracking-tight">Was fehlt?</h3>
        <div className="mt-3 flex flex-col gap-2">
          {items.map((item, i) => (
            <div key={i} className="flex gap-2">
              <input
                value={item.label}
                onChange={(e) => setItems((prev) => prev.map((p, idx) => (idx === i ? { ...p, label: e.target.value } : p)))}
                placeholder="Artikel, z. B. Allzweckreiniger"
                className={inputCls}
                aria-label={`Artikel ${i + 1}`}
              />
              <input
                value={item.qty}
                onChange={(e) => setItems((prev) => prev.map((p, idx) => (idx === i ? { ...p, qty: e.target.value } : p)))}
                placeholder="Menge"
                className="w-28 shrink-0 rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-primary/60"
                aria-label={`Menge ${i + 1}`}
              />
              {items.length > 1 && (
                <button
                  onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}
                  className="shrink-0 px-2 text-faint transition hover:text-danger"
                  aria-label="Position entfernen"
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
        <button
          onClick={() => setItems((prev) => [...prev, { label: "", qty: "" }])}
          className="mt-2 text-sm font-semibold text-primary transition hover:opacity-70"
        >
          + Weitere Position
        </button>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz (optional), z. B. für Objekt INJOY" className={`${inputCls} mt-3`} />
        <button
          onClick={submit}
          disabled={busy || !items.some((i) => i.label.trim())}
          className="mt-4 rounded-full bg-primary px-6 py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
        >
          Bestellung einreichen
        </button>
        {hint && <p className="mt-3 text-[13px] text-soft">{hint}</p>}
      </div>

      <h3 className="mt-10 text-section font-bold tracking-tight">{isLead ? "Alle Bestellungen" : "Meine Bestellungen"}</h3>
      {orders.length === 0 ? (
        <p className="mt-3 text-[15px] text-faint">Noch keine Bestellungen.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {orders.map((o) => (
            <li key={o.id} className="rounded-card bg-white px-5 py-4 ring-1 ring-line">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold leading-snug tracking-tight">
                    {o.items.map((i) => `${i.label}${i.qty ? ` × ${i.qty}` : ""}`).join(", ")}
                  </p>
                  <p className="mt-1 text-[13px] text-faint">
                    {isLead ? `${o.userName} · ` : ""}
                    {dateLabel(o.createdAt)}
                    {o.note ? ` · „${o.note}"` : ""}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold ${STATUS_CHIP[o.status]}`}>
                  {MATERIAL_STATUS_LABELS[o.status]}
                </span>
              </div>
              {isLead ? (
                <div className="mt-3 flex gap-1.5">
                  {(Object.keys(MATERIAL_STATUS_LABELS) as MaterialStatus[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => void setStatus(o.id, s)}
                      disabled={busy || o.status === s}
                      className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition disabled:opacity-50 ${
                        o.status === s ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"
                      }`}
                    >
                      {MATERIAL_STATUS_LABELS[s]}
                    </button>
                  ))}
                </div>
              ) : (
                o.status === "offen" && (
                  <button
                    onClick={() => void cancel(o.id)}
                    disabled={busy}
                    className="mt-2 text-[13px] font-medium text-faint transition hover:text-danger disabled:opacity-50"
                  >
                    Zurückziehen
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
