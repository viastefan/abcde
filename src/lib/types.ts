export type GeoPoint = {
  lat: number;
  lng: number;
  /** gemessene Genauigkeit in Metern (wird mitgespeichert, nichts vorgetäuscht) */
  accuracy?: number;
  at: string; // ISO
};

export type UserRole = "solo" | "lead";

export type StoredUser = {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  createdAt: string;
};

export type SessionUser = { id: string; email: string; name: string; role: UserRole };

export type BreakPeriod = {
  id: string;
  startAt: string;
  endAt?: string;
};

export type ShiftStatus = "running" | "paused" | "done";

export type Shift = {
  id: string;
  userEmail: string;
  status: ShiftStatus;
  startAt: string;
  endAt?: string;
  startGeo?: GeoPoint;
  endGeo?: GeoPoint;
  breaks: BreakPeriod[];
  /** Ort oder Kunde, optional */
  label?: string;
  note?: string;
  createdAt: string;
};

/** Netto-Arbeitszeit in Millisekunden (Pausen abgezogen). */
export function netMs(shift: Shift, now = Date.now()): number {
  const end = shift.endAt ? new Date(shift.endAt).getTime() : now;
  let total = end - new Date(shift.startAt).getTime();
  for (const b of shift.breaks) {
    const bEnd = b.endAt ? new Date(b.endAt).getTime() : now;
    total -= bEnd - new Date(b.startAt).getTime();
  }
  return Math.max(0, total);
}

/** „7 h 23 min" / „42 min" — ruhige, lesbare Dauer. */
export function formatDuration(ms: number): string {
  const min = Math.round(ms / 60000);
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h <= 0) return `${m} min`;
  return `${h} h ${String(m).padStart(2, "0")} min`;
}

/** „1.234,56 €" — deutsches Geldformat. */
export function formatEuro(value: number): string {
  return `${value.toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} €`;
}

/* ── Stufe 3: Arbeits-Kalender ─────────────────────────────────────────── */

export type ScheduleEntry = {
  id: string;
  userEmail: string;
  /** YYYY-MM-DD */
  date: string;
  /** "HH:MM" */
  startTime: string;
  endTime?: string;
  /** Was / wo — z. B. „Fitnessstudio putzen" */
  title: string;
  label?: string;
  createdAt: string;
};

/* ── Stufe 4/5: Verträge + Rechnungen ──────────────────────────────────── */

export type Contract = {
  id: string;
  userEmail: string;
  client: string;
  /** Stundensatz in Euro */
  hourlyRate: number;
  startDate?: string;
  endDate?: string;
  note?: string;
  createdAt: string;
};

export type InvoiceItem = {
  description: string;
  hours: number;
  rate: number;
  amount: number;
};

export type InvoiceStatus = "draft" | "open" | "paid";

export type Invoice = {
  id: string;
  userEmail: string;
  /** z. B. „RE-2026-001" */
  number: string;
  client: string;
  contractId?: string;
  /** YYYY-MM-DD */
  periodFrom: string;
  periodTo: string;
  items: InvoiceItem[];
  totalNet: number;
  vatRate: number;
  totalVat: number;
  totalGross: number;
  status: InvoiceStatus;
  createdAt: string;
  sentAt?: string;
  sentTo?: string;
};

/* ── Stufe 6/7: Rundgang + Bericht ─────────────────────────────────────── */

export type WalkCategory = "ok" | "mangel" | "dringend";

export type WalkEntry = {
  id: string;
  note: string;
  category: WalkCategory;
  /** Blob-URL (produktiv) oder Data-URL (Vorschau-Modus ohne Blob-Store) */
  photoUrl?: string;
  geo?: GeoPoint;
  at: string;
};

export type WalkReport = {
  /** Strukturierte Zusammenfassung (automatisch erstellt) */
  summary: string;
  counts: { ok: number; mangel: number; dringend: number };
  createdAt: string;
  sentTo?: string;
  sentAt?: string;
};

export type WalkStatus = "running" | "done";

export type Walkthrough = {
  id: string;
  userEmail: string;
  /** Objekt, z. B. „Fitnessstudio Landshut" */
  title: string;
  status: WalkStatus;
  startedAt: string;
  endedAt?: string;
  entries: WalkEntry[];
  report?: WalkReport;
  createdAt: string;
};
