"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  MATERIAL_CATEGORIES,
  MATERIAL_CATEGORY_LABELS,
  MATERIAL_STATUS_LABELS,
  type MaterialCategory,
  type MaterialOrder,
  type MaterialStatus,
} from "@/lib/types";
import PageHero from "./PageHero";
import { EmptyState } from "./UiStates";
import NelloFill, { str } from "./NelloFill";

/**
 * Materialbestellung: Arbeitskraft reicht ein, was fehlt, und sieht ihre
 * Bestellungen; der Admin sieht alle und setzt den Status
 * offen → bestellt → erledigt.
 *
 * Aufbau (13.12.2026): eine warme Karte "Was fehlt?" mit Segment für die
 * Kategorie, Schnellwahl-Chips je Kategorie (Tippen legt die Position an
 * oder zählt die Menge hoch), Positionen als Zeilen mit Mengen-Stepper und
 * eine breite Haupttaste. Darunter die Bestellungen als ruhige Karten mit
 * Kategorie-Zeichen und farbigem Status. Menge bleibt ein Text (API).
 */

type Item = { label: string; qty: string };

const QUICK: Record<MaterialCategory, string[]> = {
  material: ["Allzweckreiniger", "Glasreiniger", "Müllbeutel", "Handtuchpapier", "Toilettenpapier", "Mikrofasertücher", "Handschuhe", "Seife"],
  geraete: ["Staubsaugerbeutel", "Wischbezug", "Eimer", "Sprühflasche", "Akku", "Leiter"],
  dokumente: ["Schlüssel", "Zugangskarte", "Reinigungsplan", "Formular"],
  sonstiges: ["Arbeitskleidung", "Arbeitsschuhe", "Erste-Hilfe-Set"],
};

const CAT_TONE: Record<MaterialCategory, string> = {
  material: "tg-green",
  geraete: "tg-teal",
  dokumente: "tg-violet",
  sonstiges: "tg-grey",
};

const ICON: Record<MaterialCategory, ReactNode> = {
  material: <path d="M9 3h6v3l2 3v11a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V9l2-3V3Zm-2 9h10" />,
  geraete: <path d="M14.5 5.5a4 4 0 0 0-5.3 5.3L4 16l4 4 5.2-5.2a4 4 0 0 0 5.3-5.3l-2.6 2.6-2.4-.6-.6-2.4 2.6-2.6Z" />,
  dokumente: <path d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1Zm7 0v4h4M9 12h6M9 16h6" />,
  sonstiges: <path d="M4 8l8-4 8 4-8 4-8-4Zm0 0v8l8 4 8-4V8M12 12v8" />,
};

function CatIcon({ c }: { c: MaterialCategory }) {
  return (
    <svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      {ICON[c]}
    </svg>
  );
}

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}

/** Zählt die führende Zahl einer Menge hoch/runter, Rest bleibt ("2 Kanister"). */
function stepQty(qty: string, d: number): string {
  const m = qty.trim().match(/^(\d+)(.*)$/);
  const n = m ? parseInt(m[1], 10) : 0;
  const rest = m ? m[2] : qty.trim() ? ` ${qty.trim()}` : "";
  const next = Math.max(0, n + d);
  if (next === 0) return rest.trim();
  return `${next}${rest}`;
}

export default function MaterialsView() {
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [isLead, setIsLead] = useState(false);
  const [orders, setOrders] = useState<MaterialOrder[]>([]);
  const [items, setItems] = useState<Item[]>([{ label: "", qty: "" }]);
  const [category, setCategory] = useState<MaterialCategory>("material");
  const [filter, setFilter] = useState<MaterialCategory | "alle">("alle");
  const [note, setNote] = useState("");
  const [sites, setSites] = useState<string[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);
  const [urgent, setUrgent] = useState(false);
  /** Mehrere Objekte mit eigener Liste: was schon fertig zugeordnet ist. */
  const [ready, setReady] = useState<{ siteName: string; items: Item[] }[]>([]);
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
    void (async () => {
      const r = await fetch("/api/company", { cache: "no-store" }).catch(() => null);
      if (!r?.ok) return;
      const names = ((await r.json()).company?.sites || []).map((s: { name: string }) => s.name).filter(Boolean) as string[];
      setSites(names);
      if (names.length === 1) setChosen((c) => (c.length ? c : names));
    })();
  }, [load]);

  if (hasCompany === null || !hasCompany) return null;

  const filled = items.filter((i) => i.label.trim());
  const taken = new Set(filled.map((i) => i.label.trim().toLowerCase()));

  function patch(i: number, p: Partial<Item>) {
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...p } : it)));
    setHint("");
  }

  function quick(label: string) {
    setHint("");
    setItems((prev) => {
      const at = prev.findIndex((p) => p.label.trim().toLowerCase() === label.toLowerCase());
      if (at >= 0) return prev.map((p, idx) => (idx === at ? { ...p, qty: stepQty(p.qty || "1", 1) } : p));
      const empty = prev.findIndex((p) => !p.label.trim());
      if (empty >= 0) return prev.map((p, idx) => (idx === empty ? { label, qty: p.qty || "1" } : p));
      return [...prev, { label, qty: "1" }];
    });
  }

  /** Für jedes gewählte Objekt eine eigene Liste; „Alle Objekte" gibt es nur für die Leitung. */
  const current = filled.length ? (chosen.length ? chosen : [""]).map((siteName) => ({ siteName, items: filled })) : [];
  const batch = [...ready, ...current];
  const placed = isLead || !filled.length || chosen.length > 0;

  /** Diese Liste ist fertig, die nächste ist für andere Objekte. */
  function next() {
    if (!current.length || !placed) return;
    setReady((r) => [...r, ...current]);
    setItems([{ label: "", qty: "" }]);
    setChosen([]);
  }

  async function submit() {
    if (!batch.length || !placed) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orders: batch, category, urgent, note: note.trim() || undefined }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Das hat nicht geklappt.");
      return;
    }
    setItems([{ label: "", qty: "" }]);
    setNote("");
    setReady([]);
    setUrgent(false);
    if (sites.length !== 1) setChosen([]);
    setHint(batch.length > 1 ? `${batch.length} Bestellungen sind raus.` : "Bestellung ist raus.");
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

  const shown = orders.filter((o) => filter === "alle" || (o.category || "material") === filter);
  const openCount = orders.filter((o) => o.status !== "erledigt").length;

  return (
    <section>
      <PageHero icon="putzmittel" tone="#48463f" title="Was fehlt?" text={openCount > 0 ? `${openCount} ${openCount === 1 ? "Bestellung ist" : "Bestellungen sind"} noch offen.` : "Antippen, Menge wählen, bestellen. Die Leitung sieht es sofort."} />
      <div className="mt2">
      <div className="mt2-shelf">
        <div className="nb-chips" role="radiogroup" aria-label="Kategorie">
          {MATERIAL_CATEGORIES.map((c) => (
            <button key={c} type="button" role="radio" aria-checked={category === c} aria-pressed={category === c} onClick={() => setCategory(c)}>{MATERIAL_CATEGORY_LABELS[c]}</button>
          ))}
        </div>
        <ul>
          {QUICK[category].map((q) => {
            const n = items.find((i) => i.label.trim().toLowerCase() === q.toLowerCase())?.qty;
            const on = taken.has(q.toLowerCase());
            return (
              <li key={q}>
                <button type="button" onClick={() => quick(q)} className={on ? "is-on" : ""} aria-label={`${q}${on ? `, ${n}` : ""}`}>
                  <span className={`tg ${CAT_TONE[category]} mt2-ic`}><CatIcon c={category} /></span>
                  <b>{q}</b>
                  {on ? <em key={n}>{n || 1}</em> : <i aria-hidden>+</i>}
                </button>
              </li>
            );
          })}
        </ul>
      </div>
      <div className="mt2-cart">
        <h3>Deine Bestellung</h3>
        <NelloFill topic="material" example="Zwei Flaschen Glasreiniger und Müllbeutel für die Praxis, dringend" known={chosen.length ? { siteName: chosen[0] } : isLead ? { siteName: "Alle Objekte" } : undefined}
          onFields={(f) => {
            const s = str(f, "siteName");
            if (sites.includes(s)) setChosen((c) => (c.includes(s) ? c : [s]));
            if (f.urgent === true) setUrgent(true);
            const got = (Array.isArray(f.items) ? f.items : []).flatMap((i: { label?: unknown; qty?: unknown }) => (typeof i?.label === "string" && i.label ? [{ label: i.label, qty: typeof i.qty === "string" ? i.qty : "" }] : []));
            if (got.length) setItems(got);
          }} />
        {ready.length > 0 && (
          <ul className="mt2-ready">
            {ready.map((r, i) => (
              <li key={`${r.siteName}-${i}`}>
                <span><b>{r.siteName || "Alle Objekte"}</b>{r.items.map((x) => `${x.label}${x.qty ? ` × ${x.qty}` : ""}`).join(", ")}</span>
                <button type="button" onClick={() => setReady((p) => p.filter((_, n) => n !== i))} aria-label={`Liste für ${r.siteName || "alle Objekte"} entfernen`}>Entfernen</button>
              </li>
            ))}
          </ul>
        )}
        {sites.length > 0 ? (
          <div className="nb-chips mt2-sites" role="group" aria-label="Für welche Objekte?">
            {isLead && <button type="button" aria-pressed={!chosen.length} onClick={() => setChosen([])}>Alle Objekte</button>}
            {sites.map((s) => <button key={s} type="button" aria-pressed={chosen.includes(s)} onClick={() => setChosen((c) => (c.includes(s) ? c.filter((x) => x !== s) : [...c, s]))}>{s}</button>)}
          </div>
        ) : !isLead && <p className="mt-3 text-[16px] font-semibold text-soft">Es gibt noch kein Objekt. Deine Leitung legt zuerst eins an.</p>}

        {/* Positionen */}
        <div className="mt-4 flex flex-col gap-2">
          {items.map((item, i) => (
            <div key={i} className="mat-row flex items-center gap-1.5 rounded-2xl p-1.5">
              <input
                value={item.label}
                onChange={(e) => patch(i, { label: e.target.value })}
                placeholder={i === 0 ? "Artikel, z. B. Glasreiniger" : "Weiterer Artikel"}
                className="min-w-0 flex-1 bg-transparent px-2.5 py-2 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint"
                aria-label={`Artikel ${i + 1}`}
              />
              <div className="mat-step flex shrink-0 items-center rounded-full">
                <button
                  onClick={() => patch(i, { qty: stepQty(item.qty, -1) })}
                  className="grid h-9 w-8 place-items-center rounded-full text-[20px] font-bold text-soft transition active:scale-90"
                  aria-label="Weniger"
                >
                  −
                </button>
                <input
                  value={item.qty}
                  onChange={(e) => patch(i, { qty: e.target.value })}
                  placeholder="0"
                  className="w-9 bg-transparent text-center text-[17px] font-extrabold tabular-nums outline-none placeholder:text-faint"
                  aria-label={`Menge ${i + 1}`}
                />
                <button
                  onClick={() => patch(i, { qty: stepQty(item.qty, 1) })}
                  className="grid h-9 w-8 place-items-center rounded-full text-[20px] font-bold text-ink transition active:scale-90"
                  aria-label="Mehr"
                >
                  +
                </button>
              </div>
              {items.length > 1 && (
                <button
                  onClick={() => setItems((prev) => prev.filter((_, idx) => idx !== i))}
                  className="grid h-9 w-8 shrink-0 place-items-center rounded-full text-faint transition hover:text-danger"
                  aria-label="Position entfernen"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" aria-hidden>
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>

        <button
          onClick={() => setItems((prev) => [...prev, { label: "", qty: "" }])}
          className="mt-2 flex items-center gap-2 rounded-full px-3 py-2 text-[16px] font-bold text-soft transition hover:text-ink"
        >
          <span aria-hidden className="text-[20px] leading-none">+</span>
          Weitere Position
        </button>

        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Notiz für die Leitung (optional)"
          className="mat-row mt-3 w-full rounded-2xl px-4 py-3.5 text-[17px] font-semibold outline-none placeholder:font-medium placeholder:text-faint"
        />

        <div className="nb-chips mt2-sites" role="radiogroup" aria-label="Wie eilig?">
          <button type="button" role="radio" aria-checked={!urgent} aria-pressed={!urgent} onClick={() => setUrgent(false)}>Normal</button>
          <button type="button" role="radio" aria-checked={urgent} aria-pressed={urgent} onClick={() => setUrgent(true)}>Dringend</button>
        </div>
        {filled.length > 0 && placed && sites.length > 1 && (
          <button type="button" onClick={next} className="mt2-next">Noch eine Liste für ein anderes Objekt</button>
        )}

        <button
          onClick={submit}
          disabled={busy || !batch.length || !placed}
          className="mt-5 w-full rounded-full bg-ink py-3 text-[17px] font-bold text-paper transition active:scale-[.98] disabled:opacity-40"
        >
          {!placed ? "Wähle zuerst ein Objekt" : batch.length > 1 ? `Für ${batch.length} Objekte bestellen` : filled.length > 1 ? `${filled.length} Positionen bestellen` : "Bestellen"}
        </button>
        {hint && <p className="mt-3 text-center text-[16px] font-semibold text-soft">{hint}</p>}
      </div>
      </div>

      {/* Bestellungen */}
      <div className="mt-12 flex items-center justify-between gap-3">
        <h3 className="text-section font-extrabold tracking-tight">{isLead ? "Alle Bestellungen" : "Meine Bestellungen"}</h3>
        {openCount > 0 && <span className="tg tg-grey shrink-0 rounded-full px-3 py-1 text-[15px] font-bold">{openCount} offen</span>}
      </div>

      {orders.length > 0 && (
        <div className="-mx-1 mt-4 flex gap-2 overflow-x-auto px-1 pb-1" role="tablist" aria-label="Nach Kategorie filtern" style={{ scrollbarWidth: "none" }}>
          {(["alle", ...MATERIAL_CATEGORIES] as const).map((c) => (
            <button
              key={c}
              role="tab"
              aria-selected={filter === c}
              onClick={() => setFilter(c)}
              className={`shrink-0 rounded-full px-4 py-2 text-[15px] font-bold transition ${filter === c ? "sel-on" : "bg-fill text-soft hover:text-ink"}`}
            >
              {c === "alle" ? "Alle" : MATERIAL_CATEGORY_LABELS[c]}
            </button>
          ))}
        </div>
      )}

      {orders.length === 0 ? (
        <p className="mt-3 text-[16px] font-semibold text-soft">Noch keine.</p>
      ) : shown.length === 0 ? (
        <p className="mt-6 text-[17px] font-semibold text-soft">In dieser Kategorie ist nichts bestellt.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {shown.map((o) => {
            const cat = (o.category || "material") as MaterialCategory;
            return (
              <li key={o.id} className={`mo ${o.status === "erledigt" ? "is-done" : ""}`}>
                <div className="mo-top">
                  <span className="mo-pic">{cat === "material" ? <img src="/icons3d/putzmittel.png" alt="" /> : <CatIcon c={cat} />}</span>
                  <ul>{o.items.map((i, n) => <li key={n}><b>{i.label}</b><em>{i.qty || 1} ×</em></li>)}</ul>
                </div>
                {o.note && <p className="mo-note">{o.note}</p>}
                <ol className={`mo-way ${o.urgent && o.status !== "erledigt" ? "is-urgent" : ""}`}>
                  {(["offen", "bestellt", "erledigt"] as MaterialStatus[]).map((s, i, all) => {
                    const at = all.indexOf(o.status);
                    return <li key={s} className={`${i <= at ? "is-on" : ""} ${i === at ? "is-now" : ""}`}>{i === 0 ? (at === 0 && o.urgent ? "Dringend" : "Gemeldet") : i === 1 ? "Bestellt" : "Ist da"}</li>;
                  })}
                </ol>
                <p className="mo-who"><b>{o.siteName || "Alle Objekte"}</b>{[isLead ? o.userName : "", dateLabel(o.createdAt)].filter(Boolean).join(", ")}</p>

                {isLead ? (
                  <div className="cal2-seg mt-4" role="radiogroup" aria-label="Status setzen">
                    {(Object.keys(MATERIAL_STATUS_LABELS) as MaterialStatus[]).map((s) => (
                      <button
                        key={s}
                        role="radio"
                        aria-checked={o.status === s}
                        onClick={() => void setStatus(o.id, s)}
                        disabled={busy || o.status === s}
                        className={`flex-1 rounded-full py-2 text-[15px] font-bold transition-colors duration-200 ${o.status === s ? "cal2-seg-on" : "text-soft"}`}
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
                      className="mo-back"
                    >
                      Zurückziehen
                    </button>
                  )
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
