"use client";

import { useCallback, useEffect, useState } from "react";
import PayrollTermsLock from "./PayrollTermsLock";
import { TimeInput } from "./TimeField";

/**
 * Lohn-Einstellungen + Export (Bündel 8): Zuschlags-Regeln der Firma,
 * Lohn-Stammdaten und Qualifikationen je Mitarbeiter, Export-Links
 * (CSV/PDF für das Lohnbüro). Reine Datenfelder — keine Steuer-Aussage.
 */

const smallInputCls =
  "rounded-xl bg-fill px-3 py-2 text-[15px] outline-none focus:ring-2 focus:ring-ink/70";

type Settings = { nightPct: number; sundayPct: number; holidayPct: number; nightFrom: string; nightTo: string; earlyPct: number; earlyFrom: string; earlyTo: string };
type Profile = {
  email: string;
  name: string;
  payroll: { hourlyRate?: number; employmentKind?: string; note?: string };
  qualifications: string[];
};

export default function PayrollAdmin({ month }: { month: string }) {
  const [settings, setSettings] = useState<Settings | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/payroll/settings", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setSettings(data.settings || null);
    setProfiles(
      (data.profiles || []).map((p: Profile) => ({
        ...p,
        payroll: p.payroll || {},
        qualifications: p.qualifications || [],
      })),
    );
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save() {
    if (!settings) return;
    setBusy(true);
    setNote("");
    const res = await fetch("/api/admin/payroll/settings", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        settings,
        profiles: profiles.map((p) => ({
          email: p.email,
          payroll: {
            hourlyRate:
              p.payroll.hourlyRate === undefined || (p.payroll.hourlyRate as unknown) === ""
                ? null
                : Number(p.payroll.hourlyRate),
            employmentKind: p.payroll.employmentKind || "",
            note: p.payroll.note || "",
          },
          qualifications: p.qualifications,
        })),
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setNote(data.error || "Speichern fehlgeschlagen.");
      return;
    }
    setNote("Gespeichert.");
    void load();
  }

  function setProfile(email: string, patch: Partial<Profile["payroll"]>) {
    setProfiles((prev) =>
      prev.map((p) => (p.email === email ? { ...p, payroll: { ...p.payroll, ...patch } } : p)),
    );
  }
  function setQualifications(email: string, text: string) {
    const list = text
      .split(",")
      .map((q) => q.trim())
      .filter(Boolean)
      .slice(0, 12);
    setProfiles((prev) => prev.map((p) => (p.email === email ? { ...p, qualifications: list } : p)));
  }

  if (!settings) return null;

  return (
    <div className="mt-6">
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`/api/admin/payroll/export?month=${month}&format=csv`}
          className="rounded-full bg-ink px-4 py-2 text-[14px] font-semibold text-paper transition hover:opacity-80"
        >
          Lohn-Export CSV
        </a>
        <a
          href={`/api/admin/payroll/export?month=${month}&format=pdf`}
          className="rounded-full bg-fill px-4 py-2 text-[14px] font-semibold transition hover:opacity-80"
        >
          Lohn-Export PDF
        </a>
        <a
          href={`/api/wages/pdf?month=${month}&all=1`}
          download
          className="rounded-full bg-fill px-4 py-2 text-[14px] font-semibold transition hover:opacity-80"
        >
          Alle Lohnzettel als PDF
        </a>
        <a
          href={`/api/admin/tax-export?month=${month}&format=csv`}
          className="rounded-full bg-fill px-4 py-2 text-[14px] font-semibold transition hover:opacity-80"
        >
          Steuer-Vorbereitung CSV
        </a>
        <a
          href={`/api/admin/tax-export?month=${month}&format=pdf`}
          className="rounded-full bg-fill px-4 py-2 text-[14px] font-semibold transition hover:opacity-80"
        >
          Steuer-Vorbereitung PDF
        </a>
        <span className="text-[14px] font-medium text-soft">Für das Lohnbüro · nur freigegebene Zeiten · Steuer-Datei: Vorbereitung für den Steuerberater, keine Steuererklärung</span>
      </div>

      <PayrollTermsLock month={month} members={profiles.map((p) => ({ email: p.email, name: p.name }))} />

      <div className="mt-4 rounded-card bg-fill p-4">
        <p className="text-[14px] font-semibold">Zuschläge</p>
        <div className="mt-3 flex flex-wrap items-end gap-2">
          {(
            [
              { key: "nightPct", label: "Nacht %" },
              { key: "sundayPct", label: "Sonntag %" },
              { key: "holidayPct", label: "Feiertag %" },
              { key: "earlyPct", label: "Früh %" },
            ] as const
          ).map((f) => (
            <label key={f.key} className="flex flex-col gap-1 text-[14px] font-medium text-soft">
              {f.label}
              <input
                type="number"
                min={0}
                max={1000}
                value={settings[f.key]}
                onChange={(e) => setSettings((s) => (s ? { ...s, [f.key]: Number(e.target.value) } : s))}
                className={`${smallInputCls} w-24 bg-paper`}
              />
            </label>
          ))}
          <label className="flex flex-col gap-1 text-[14px] font-medium text-soft">
            Nacht von
            <TimeInput
              value={settings.nightFrom}
              onChange={(e) => setSettings((s) => (s ? { ...s, nightFrom: e.target.value } : s))}
              className={`${smallInputCls} bg-paper`}
            />
          </label>
          <label className="flex flex-col gap-1 text-[14px] font-medium text-soft">
            Nacht bis
            <TimeInput
              value={settings.nightTo}
              onChange={(e) => setSettings((s) => (s ? { ...s, nightTo: e.target.value } : s))}
              className={`${smallInputCls} bg-paper`}
            />
          </label>
          <label className="flex flex-col gap-1 text-[14px] font-medium text-soft">
            Früh von
            <TimeInput
              value={settings.earlyFrom}
              onChange={(e) => setSettings((s) => (s ? { ...s, earlyFrom: e.target.value } : s))}
              className={`${smallInputCls} bg-paper`}
            />
          </label>
          <label className="flex flex-col gap-1 text-[14px] font-medium text-soft">
            Früh bis
            <TimeInput
              value={settings.earlyTo}
              onChange={(e) => setSettings((s) => (s ? { ...s, earlyTo: e.target.value } : s))}
              className={`${smallInputCls} bg-paper`}
            />
          </label>
        </div>

        {profiles.length > 0 && (
          <ul className="mt-4 flex flex-col gap-3">
            {profiles.map((p) => (
              <li key={p.email} className="rounded-2xl bg-paper p-3.5">
                <p className="text-[14px] font-semibold">{p.name}</p>
                {/* Lohn und Anstellung stehen im Vertrag: ändern unter Löhne, mit Zustimmung. */}
                <p className="mt-1 text-[14px] font-medium text-soft">
                  {p.payroll.hourlyRate ? `${p.payroll.hourlyRate.toLocaleString("de-DE", { style: "currency", currency: "EUR" })} je Stunde` : "Noch kein Vertrag"}
                  {p.payroll.employmentKind ? `, ${p.payroll.employmentKind}` : ""}. Ändern unter Löhne.
                </p>
                <label className="mt-2 flex flex-col gap-1 text-[14px] font-medium text-soft">
                  Qualifikationen (für Vertretungen)
                  <input
                    defaultValue={p.qualifications.join(", ")}
                    onBlur={(e) => setQualifications(p.email, e.target.value)}
                    placeholder="z. B. Fenster, Büro, INJOY Neuötting"
                    className={smallInputCls}
                  />
                </label>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => void save()}
          disabled={busy}
          className="mt-4 rounded-full bg-ink px-5 py-2.5 text-[15px] font-semibold text-paper transition hover:opacity-80 disabled:opacity-50"
        >
          Speichern
        </button>
        {note && <p className="mt-2 text-[14px] font-medium text-soft">{note}</p>}
      </div>
    </div>
  );
}
