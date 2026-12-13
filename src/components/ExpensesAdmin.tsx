"use client";

/**
 * Ausgaben (Bündel 13): Admin erfasst Firmen-Ausgaben manuell oder per
 * Kassenbon-Scan. Der Scan legt den Bon als Beleg ab und schlägt —
 * wenn ein KI-Schlüssel gilt — Betrag, Datum und Händler vor; was
 * nicht sicher erkannt wird, bleibt leer. Der Admin prüft jeden Wert
 * in der Maske und speichert aktiv. Liste je Monat mit Kategorie-
 * Summen; die Ausgaben fließen in die Steuer-Vorbereitung ein.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { ErrorNote } from "./UiStates";
import { DateInput } from "./TimeField";

type Expense = {
  id: string;
  amount: number;
  category: string;
  date: string;
  note?: string;
  siteName?: string;
  merchant?: string;
  receiptUrl?: string;
};
type Totals = {
  total: number;
  count: number;
  byCategory: { category: string; label: string; total: number; count: number }[];
};
type ScanDraft = { amount: number | null; date: string | null; merchant: string | null };

const CATEGORIES = [
  { id: "putzmittel", label: "Putzmittel" },
  { id: "geraete", label: "Geräte" },
  { id: "fahrtkosten", label: "Fahrtkosten" },
  { id: "material", label: "Material" },
  { id: "sonstiges", label: "Sonstiges" },
];
const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const labelCls = "mb-1.5 block text-[13px] font-semibold text-soft";
const eur = (v: number) => `${v.toFixed(2).replace(".", ",")} €`;

export default function ExpensesAdmin({ month }: { month: string }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [totals, setTotals] = useState<Totals | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("sonstiges");
  const [date, setDate] = useState("");
  const [note, setNote] = useState("");
  const [siteName, setSiteName] = useState("");
  const [merchant, setMerchant] = useState("");
  const [receiptUrl, setReceiptUrl] = useState<string | undefined>(undefined);
  const [scanNote, setScanNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    const res = await fetch(`/api/admin/expenses?month=${month}`, { cache: "no-store" }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setExpenses(data.expenses);
      setTotals(data.totals);
    }
  }, [month]);
  useEffect(() => {
    void load();
  }, [load]);

  function resetForm() {
    setEditingId(null);
    setAmount("");
    setCategory("sonstiges");
    setDate("");
    setNote("");
    setSiteName("");
    setMerchant("");
    setReceiptUrl(undefined);
    setScanNote(null);
  }

  function startEdit(e: Expense) {
    setEditingId(e.id);
    setAmount(String(e.amount).replace(".", ","));
    setCategory(e.category);
    setDate(e.date);
    setNote(e.note || "");
    setSiteName(e.siteName || "");
    setMerchant(e.merchant || "");
    setReceiptUrl(e.receiptUrl);
    setScanNote(null);
    setError(null);
  }

  function scanFile(file: File | undefined) {
    if (!file) return;
    if (file.size > 4_200_000) {
      setError("Das Foto ist zu groß (max. ca. 4 MB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      setBusy(true);
      setError(null);
      const res = await fetch("/api/admin/expenses/scan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: String(reader.result || "") }),
      }).catch(() => null);
      setBusy(false);
      const json = res ? await res.json().catch(() => null) : null;
      if (!res?.ok) {
        setError(json?.error || "Scan ging nicht.");
        return;
      }
      const draft = json.draft as ScanDraft;
      setReceiptUrl(json.receiptUrl);
      if (draft.amount !== null) setAmount(String(draft.amount).replace(".", ","));
      if (draft.date) setDate(draft.date);
      if (draft.merchant) setMerchant(draft.merchant);
      if (json.categorySuggestion) setCategory(json.categorySuggestion);
      setScanNote(json.note || null);
    };
    reader.readAsDataURL(file);
  }

  async function save() {
    setBusy(true);
    setError(null);
    const payload = {
      amount: amount.replace(",", "."),
      category,
      date,
      note: note || undefined,
      siteName: siteName || undefined,
      merchant: merchant || undefined,
      receiptUrl,
    };
    const res = await fetch("/api/admin/expenses", {
      method: editingId ? "PATCH" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(editingId ? { id: editingId, ...payload } : payload),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError((res && (await res.json().catch(() => null))?.error) || "Speichern ging nicht.");
      return;
    }
    resetForm();
    await load();
  }

  async function remove(id: string) {
    setBusy(true);
    await fetch("/api/admin/expenses", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, action: "delete" }),
    }).catch(() => null);
    setBusy(false);
    if (editingId === id) resetForm();
    await load();
  }

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-section font-bold tracking-tight">Ausgaben</h3>
        <span className="text-[12px] text-faint">Fließen in die Steuer-Vorbereitung ein · Belege bleiben gespeichert</span>
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => scanFile(e.target.files?.[0])}
      />
      <div className="mt-3 rounded-card p-4 ring-1 ring-line">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            disabled={busy}
            className="rounded-full bg-ink px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-ink/70 disabled:opacity-50"
          >
            Kassenbon scannen
          </button>
          <span className="text-[12px] text-faint">Foto aufnehmen oder wählen — Werte werden vorgeschlagen, du prüfst sie.</span>
        </div>
        {scanNote && <p className="mt-2 text-[13px] font-semibold text-primary">{scanNote}</p>}
        {receiptUrl && <p className="mt-1 text-[12px] text-faint">Beleg ist an dieser Ausgabe gespeichert.</p>}
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          <label className="block">
            <span className={labelCls}>Betrag (€)</span>
            <input value={amount} onChange={(e) => setAmount(e.target.value)} inputMode="decimal" placeholder="0,00" className={inputCls} />
          </label>
          <label className="block">
            <span className={labelCls}>Kategorie</span>
            <select value={category} onChange={(e) => setCategory(e.target.value)} className={inputCls}>
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={labelCls}>Datum</span>
            <DateInput  value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
          </label>
          <label className="block">
            <span className={labelCls}>Händler</span>
            <input value={merchant} onChange={(e) => setMerchant(e.target.value)} placeholder="Optional" className={inputCls} />
          </label>
          <label className="block">
            <span className={labelCls}>Objekt</span>
            <input value={siteName} onChange={(e) => setSiteName(e.target.value)} placeholder="Optional" className={inputCls} />
          </label>
          <label className="block">
            <span className={labelCls}>Notiz</span>
            <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" className={inputCls} />
          </label>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="mt-3 flex gap-2">
          <button
            onClick={() => void save()}
            disabled={busy || !amount || !date}
            className="rounded-full bg-ink px-5 py-2.5 text-[14px] font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
          >
            {editingId ? "Korrektur speichern" : "Ausgabe speichern"}
          </button>
          {editingId && (
            <button onClick={resetForm} className="rounded-full bg-fill px-4 py-2.5 text-[14px] font-semibold transition hover:bg-line">
              Abbrechen
            </button>
          )}
        </div>
      </div>

      {totals && totals.count > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {totals.byCategory
            .filter((c) => c.count > 0)
            .map((c) => (
              <span key={c.category} className="rounded-full bg-fill px-3 py-1.5 text-[12px] font-semibold">
                {c.label}: {eur(c.total)}
              </span>
            ))}
          <span className="rounded-full bg-ink px-3 py-1.5 text-[12px] font-semibold text-white">
            Gesamt: {eur(totals.total)}
          </span>
        </div>
      )}

      <ul className="mt-2 flex flex-col">
        {expenses.map((e) => (
          <li key={e.id} className="flex items-center gap-3 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[15px] font-semibold tracking-tight">
                {eur(e.amount)} · {CATEGORIES.find((c) => c.id === e.category)?.label || e.category}
                {e.merchant ? ` · ${e.merchant}` : ""}
              </span>
              <span className="block truncate text-[12px] text-faint">
                {e.date}
                {e.siteName ? ` · ${e.siteName}` : ""}
                {e.note ? ` · ${e.note}` : ""}
                {e.receiptUrl ? " · Beleg ✓" : ""}
              </span>
            </span>
            <button onClick={() => startEdit(e)} className="shrink-0 text-[13px] font-semibold text-primary">
              Ändern
            </button>
            <button onClick={() => void remove(e.id)} disabled={busy} className="shrink-0 text-[13px] font-semibold text-danger disabled:opacity-50">
              Löschen
            </button>
          </li>
        ))}
        {!expenses.length && <li className="py-3 text-sm text-faint">Keine Ausgaben in diesem Monat.</li>}
      </ul>
    </section>
  );
}
