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
