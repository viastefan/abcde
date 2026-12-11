"use client";

import { useCallback, useEffect, useState } from "react";
import {
  MATERIAL_CATEGORIES,
  MATERIAL_CATEGORY_LABELS,
  MATERIAL_STATUS_LABELS,
  type MaterialCategory,
  type MaterialOrder,
  type MaterialStatus,
} from "@/lib/types";
import { EmptyState } from "./UiStates";

/**
 * Materialbestellung (Bündel 3): Arbeitskraft reicht ein, was fehlt
 * (Artikel + Menge als Freitext-Positionen) und sieht ihre
 * Bestellungen; der Admin sieht alle und setzt den Status
 * offen → bestellt → erledigt. Kategorie je Bestellung (Bündel 10:
 * Material / Geräte / Dokumente / Sonstiges), Admin-Liste danach
 * filterbar.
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
  const [category, setCategory] = useState<MaterialCategory>("material");
  const [filter, setFilter] = useState<MaterialCategory | "alle">("alle");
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
      body: JSON.stringify({ items: clean, category, note: note.trim() || undefined }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Fehlgeschlagen.");
      return;
    }
    setItems([{ label: "", qty: "" }]);
    setNote("");
    setHint("Bestellung eingereicht.");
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
        {/* Kategorie wählen (Bündel 10) */}
        <div className="mt-3 flex flex-wrap gap-1.5" role="radiogroup" aria-label="Kategorie">
          {MATERIAL_CATEGORIES.map((c) => (
            <button
              key={c}
              role="radio"
              aria-checked={category === c}
              onClick={() => setCategory(c)}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                category === c ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"
              }`}
            >
              {MATERIAL_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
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
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Notiz (optional)" className={`${inputCls} mt-3`} />
        <button
          onClick={submit}
          disabled={busy || !items.some((i) => i.label.trim())}
          className="mt-4 rounded-full bg-primary px-6 py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
        >
          Einreichen
        </button>
        {hint && <p className="mt-3 text-[13px] text-soft">{hint}</p>}
      </div>

      <h3 className="mt-10 text-section font-bold tracking-tight">{isLead ? "Alle Bestellungen" : "Meine Bestellungen"}</h3>
      {/* Kategorie-Filter (Bündel 10) */}
      {orders.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5" role="tablist" aria-label="Nach Kategorie filtern">
          {(["alle", ...MATERIAL_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={filter === c}
              onClick={() => setFilter(c)}
              className={`rounded-full px-3.5 py-1.5 text-[13px] font-semibold transition ${
                filter === c ? "bg-primary text-white" : "bg-fill text-soft hover:text-ink"
              }`}
            >
              {c === "alle" ? "Alle" : MATERIAL_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      )}
      {orders.length === 0 ? (
        <EmptyState title="Noch keine Bestellungen." />
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {orders
            .filter((o) => filter === "alle" || (o.category || "material") === filter)
            .map((o) => (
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
                  <span className="mt-2 inline-block rounded-full bg-fill px-2.5 py-0.5 text-[11px] font-semibold text-soft">
                    {MATERIAL_CATEGORY_LABELS[o.category || "material"]}
                  </span>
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
