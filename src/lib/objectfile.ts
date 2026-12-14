/**
 * Objekt-Akte (13.12.2026): alles Vertragliche und Alltägliche zu einem
 * Objekt an EINEM Ort. Das Objekt selbst bleibt der JobSite-Eintrag der
 * Firma (Name, Adresse, Koordinaten, Auftraggeber) — die Akte ergänzt
 * nur, was es dort nicht gibt: Kunde/Ansprechpartner, Vertragsdaten,
 * Leistungsumfang und Hinweise vor Ort. Eine Datei je Objekt, Schlüssel
 * ist die Objekt-ID; Mandanten-Trennung über den Firmen-Pfad.
 *
 * Rechte: Vertrag, Kunde und Beträge sieht nur der Admin der Firma.
 * Hinweise (Zugang, Material) sehen zusätzlich die Kräfte, die dem
 * Objekt zugeordnet sind — der Alarm-Hinweis nur sie (s. /api/objects).
 */
import { getJson, putJson } from "./store";
import type { Company, JobSite } from "./types";
import type { DeadlineContract, NoticeUnit } from "./objectdeadline";

export type ObjectBilling = "pauschale" | "einsatz" | "stunde";

export const BILLING_LABELS: Record<ObjectBilling, string> = {
  pauschale: "Pauschale pro Monat",
  einsatz: "pro Einsatz",
  stunde: "pro Stunde",
};

export type ObjectScopeLine = { area: string; interval: string };

export type ObjectCustomer = {
  company?: string;
  contactName?: string;
  phone?: string;
  email?: string;
  billingAddress?: string;
};

export type ObjectContract = DeadlineContract & {
  billing?: ObjectBilling;
  /** Betrag in Euro: Monats-Pauschale, Preis je Einsatz oder Stundensatz. */
  amount?: number;
  scope?: ObjectScopeLine[];
  special?: string;
};

export type ObjectHints = {
  access?: string;
  /** Alarm-Hinweis (nie der Code selbst gefordert) — nur für zugeordnete Kräfte. */
  alarmHint?: string;
  materials?: string;
  /** Was vor Ort zu tun ist — die Kurzfassung für die Kraft. */
  todo?: string;
  wifiName?: string;
  wifiPassword?: string;
  parking?: string;
  /** Ansprechperson vor Ort (Name und Nummer). */
  onSite?: string;
};

export type ObjectFile = {
  siteId: string;
  companyId: string;
  customer?: ObjectCustomer;
  contract?: ObjectContract;
  hints?: ObjectHints;
  /** Demo-Daten (Beispiel-Firma) — in der Akte als „Beispiel" gekennzeichnet. */
  demo?: boolean;
  /** Frist, für die der Admin schon eine Inbox-Erinnerung bekam. */
  notifiedDeadline?: string;
  updatedAt: string;
  updatedBy?: string;
};

const path = (companyId: string, siteId: string) => `tmax/objectfiles/${companyId}/${siteId}.json`;

export async function getObjectFile(companyId: string, siteId: string): Promise<ObjectFile | null> {
  return getJson<ObjectFile>(path(companyId, siteId));
}

export async function saveObjectFile(file: ObjectFile): Promise<ObjectFile> {
  await putJson(path(file.companyId, file.siteId), file);
  return file;
}

/** Akte lesen — in der Demo-Firma bekommt das Objekt mit Auftraggeber
 *  einmalig einen klar markierten Beispiel-Vertrag. */
export async function loadObjectFile(company: Company, site: JobSite): Promise<ObjectFile | null> {
  const file = await getObjectFile(company.id, site.id);
  if (file || !company.demo || !site.clientEmail) return file;
  const y = new Date().getFullYear();
  const demo: ObjectFile = {
    siteId: site.id,
    companyId: company.id,
    demo: true,
    customer: {
      company: "Gemeinschaftspraxis Sommer",
      contactName: "Dr. Anna Sommer",
      phone: "0871 123 45 67",
      email: site.clientEmail,
    },
    contract: {
      term: "befristet",
      startDate: `${y - 1}-04-01`,
      endDate: `${y + 1}-03-31`,
      noticeAmount: 3,
      noticeUnit: "monate",
      renewal: "auto",
      renewalMonths: 12,
      billing: "pauschale",
      amount: 890,
      scope: [
        { area: "Praxisräume", interval: "täglich" },
        { area: "Sanitär", interval: "täglich" },
        { area: "Fenster", interval: "monatlich" },
      ],
    },
    hints: {
      access: "Schlüssel im Tresor am Empfang, Hintereingang nutzen.",
      materials: "Desinfektionsmittel im Abstellraum links.",
    },
    updatedAt: new Date().toISOString(),
  };
  await saveObjectFile(demo).catch(() => undefined);
  return demo;
}

/* ── Bereinigung der Eingaben ───────────────────────────────────────── */

function text(v: unknown, max: number): string | undefined {
  if (typeof v !== "string") return undefined;
  const t = v.trim();
  return t ? t.slice(0, max) : undefined;
}

function date(v: unknown): string | undefined {
  return typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
}

function num(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === "string" ? Number(v.replace(",", ".")) : v;
  return typeof n === "number" && Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 100) / 100 : undefined;
}

function compact<T extends Record<string, unknown>>(o: T): T | undefined {
  const out = Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && !(Array.isArray(v) && v.length === 0)));
  return Object.keys(out).length ? (out as T) : undefined;
}

export function cleanCustomer(raw: unknown): ObjectCustomer | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const email = text(r.email, 160)?.toLowerCase();
  return compact({
    company: text(r.company, 120),
    contactName: text(r.contactName, 120),
    phone: text(r.phone, 40),
    email: email && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ? email : undefined,
    billingAddress: text(r.billingAddress, 200),
  });
}

export function cleanContract(raw: unknown): ObjectContract | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  const term = r.term === "befristet" ? "befristet" : r.term === "unbefristet" ? "unbefristet" : undefined;
  const unit: NoticeUnit | undefined =
    r.noticeUnit === "tage" || r.noticeUnit === "wochen" || r.noticeUnit === "monate" ? r.noticeUnit : undefined;
  const billing: ObjectBilling | undefined =
    r.billing === "pauschale" || r.billing === "einsatz" || r.billing === "stunde" ? r.billing : undefined;
  const scope = Array.isArray(r.scope)
    ? r.scope
        .map((l) => {
          const line = (l || {}) as Record<string, unknown>;
          const area = text(line.area, 60);
          const interval = text(line.interval, 60);
          return area ? { area, interval: interval || "" } : null;
        })
        .filter((l): l is ObjectScopeLine => Boolean(l))
        .slice(0, 30)
    : undefined;
  return compact({
    term,
    startDate: date(r.startDate),
    endDate: term === "befristet" ? date(r.endDate) : undefined,
    noticeAmount: num(r.noticeAmount, 0, 400),
    noticeUnit: unit,
    renewal: r.renewal === "auto" ? ("auto" as const) : r.renewal === "keine" ? ("keine" as const) : undefined,
    renewalMonths: num(r.renewalMonths, 1, 120),
    billing,
    amount: num(r.amount, 0, 10_000_000),
    scope,
    special: text(r.special, 1200),
  });
}

export function cleanHints(raw: unknown): ObjectHints | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const r = raw as Record<string, unknown>;
  return compact({
    access: text(r.access, 400),
    alarmHint: text(r.alarmHint, 200),
    materials: text(r.materials, 400),
    todo: text(r.todo, 600),
    wifiName: text(r.wifiName, 80),
    wifiPassword: text(r.wifiPassword, 120),
    parking: text(r.parking, 200),
    onSite: text(r.onSite, 200),
  });
}
