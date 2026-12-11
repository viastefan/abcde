"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormFieldType, FormSubmission, FormTemplate } from "@/lib/types";
import { EmptyState } from "./UiStates";

/**
 * Formulare (Bündel 3): Admin legt Vorlagen an oder übernimmt die
 * Reinigungs-Start-Vorlagen; Arbeitskräfte füllen aus und sehen ihre
 * Einreichungen; der Admin sieht alle Einreichungen (Filter nach
 * Vorlage) — je Objekt und Person nachvollziehbar.
 */

const inputCls =
  "w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-primary/60";

type Builtin = { key: string; name: string; description: string; adopted: boolean; fields: { label: string; type: string }[] };
type DraftField = { label: string; type: FormFieldType; options: string; required: boolean };

const FIELD_TYPE_LABELS: Record<FormFieldType, string> = {
  text: "Kurztext",
  textarea: "Langtext",
  number: "Zahl",
  checkbox: "Ja/Nein",
  select: "Auswahl",
};

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { day: "numeric", month: "short" });
}
function timeLabel(iso: string): string {
  return new Date(iso).toLocaleTimeString("de-DE", { hour: "2-digit", minute: "2-digit" });
}

export default function FormsView() {
  const [hasCompany, setHasCompany] = useState<boolean | null>(null);
  const [isLead, setIsLead] = useState(false);
  const [templates, setTemplates] = useState<FormTemplate[]>([]);
  const [builtins, setBuiltins] = useState<Builtin[]>([]);
  const [submissions, setSubmissions] = useState<FormSubmission[]>([]);
  const [fillTemplate, setFillTemplate] = useState<FormTemplate | null>(null);
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [site, setSite] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  // Vorlagen-Editor (Admin)
  const [newName, setNewName] = useState("");
  const [newFields, setNewFields] = useState<DraftField[]>([{ label: "", type: "text", options: "", required: false }]);

  const load = useCallback(async () => {
    const res = await fetch("/api/forms", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return;
    const data = await res.json();
    setHasCompany(Boolean(data.company));
    setIsLead(data.me?.role === "lead");
    setTemplates(data.templates || []);
    setBuiltins(data.builtins || []);
    setSubmissions(data.submissions || []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const templateById = useMemo(() => new Map(templates.map((t) => [t.id, t])), [templates]);
  const visibleSubmissions = useMemo(
    () => (filter === "all" ? submissions : submissions.filter((s) => s.templateId === filter)),
    [submissions, filter],
  );

  if (hasCompany === null || !hasCompany) return null;

  async function adopt(key: string) {
    setBusy(true);
    await fetch("/api/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "adopt", builtinKey: key }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  async function createTemplate() {
    const fields = newFields.filter((f) => f.label.trim());
    if (!newName.trim() || !fields.length) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "template", name: newName.trim(), fields }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Anlegen fehlgeschlagen.");
      return;
    }
    setNewName("");
    setNewFields([{ label: "", type: "text", options: "", required: false }]);
    void load();
  }

  async function toggleTemplate(t: FormTemplate) {
    setBusy(true);
    await fetch("/api/forms", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "active", id: t.id, active: !t.active }),
    }).catch(() => null);
    setBusy(false);
    void load();
  }

  async function submitForm() {
    if (!fillTemplate) return;
    setBusy(true);
    setHint("");
    const res = await fetch("/api/forms", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "submit", templateId: fillTemplate.id, site: site.trim() || undefined, values }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      const data = res ? await res.json().catch(() => ({})) : {};
      setHint(data.error || "Fehlgeschlagen.");
      return;
    }
    setFillTemplate(null);
    setValues({});
    setSite("");
    setHint("Formular eingereicht.");
    void load();
  }

  /* ── Ausfüllen ─────────────────────────────────────────────────── */
  if (fillTemplate) {
    return (
      <section>
        <button onClick={() => setFillTemplate(null)} className="text-sm font-medium text-faint transition hover:text-ink">
          ← Formulare
        </button>
        <h2 className="mt-3 text-headline font-bold tracking-tight">{fillTemplate.name}</h2>
        {fillTemplate.description && <p className="mt-1 text-[15px] leading-[1.5] text-soft">{fillTemplate.description}</p>}
        <div className="mt-5 flex flex-col gap-4">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Objekt (optional)</span>
            <input value={site} onChange={(e) => setSite(e.target.value)} placeholder="z. B. INJOY Neuötting" className={inputCls} />
          </label>
          {fillTemplate.fields.map((f) => (
            <label key={f.id} className="block">
              <span className="mb-1.5 block text-sm font-semibold">
                {f.label}
                {f.required ? " *" : ""}
              </span>
              {f.type === "textarea" ? (
                <textarea
                  value={String(values[f.id] ?? "")}
                  onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
                  rows={3}
                  className={inputCls}
                />
              ) : f.type === "checkbox" ? (
                <button
                  type="button"
                  onClick={() => setValues((v) => ({ ...v, [f.id]: !(v[f.id] === true) }))}
                  aria-pressed={values[f.id] === true}
                  className={`flex w-full items-center justify-between rounded-2xl px-4 py-3 ring-1 transition ${
                    values[f.id] === true ? "bg-primary text-white ring-primary" : "bg-white ring-line"
                  }`}
                >
                  <span className="text-base font-medium">{values[f.id] === true ? "Ja" : "Nein"}</span>
                  <span aria-hidden>{values[f.id] === true ? "✓" : ""}</span>
                </button>
              ) : f.type === "select" ? (
                <select
                  value={String(values[f.id] ?? "")}
                  onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
                  className={inputCls}
                >
                  <option value="">Bitte wählen …</option>
                  {(f.options || []).map((o) => (
                    <option key={o} value={o}>{o}</option>
                  ))}
                </select>
              ) : (
                <input
                  type={f.type === "number" ? "number" : "text"}
                  value={String(values[f.id] ?? "")}
                  onChange={(e) => setValues((v) => ({ ...v, [f.id]: e.target.value }))}
                  className={inputCls}
                />
              )}
            </label>
          ))}
        </div>
        {hint && <p className="mt-3 text-[13px] text-danger">{hint}</p>}
        <button
          onClick={submitForm}
          disabled={busy}
          className="mt-6 w-full rounded-full bg-primary px-6 py-3.5 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
        >
          Einreichen
        </button>
      </section>
    );
  }

  /* ── Übersicht ─────────────────────────────────────────────────── */
  const activeTemplates = templates.filter((t) => t.active);
  return (
    <section>
      {hint && <p className="text-[13px] font-medium text-live">{hint}</p>}

      <h3 className="mt-6 text-section font-bold tracking-tight">Ausfüllen</h3>
      {activeTemplates.length === 0 ? (
        <div className="mt-3">
          <p className="text-[15px] text-faint">
            {isLead ? "Noch keine Formulare." : "Noch keine Formulare."}
          </p>
          {isLead && (
            <a
              href="#formular-erstellen"
              className="mt-3 inline-block rounded-full bg-primary px-4 py-2 text-sm font-semibold text-white transition hover:bg-primary/85"
            >
              Formular erstellen
            </a>
          )}
        </div>
      ) : (
        <ul className="mt-3 flex flex-col gap-3">
          {activeTemplates.map((t) => (
            <li key={t.id}>
              <button
                onClick={() => {
                  setFillTemplate(t);
                  setValues({});
                  setHint("");
                }}
                className="flex w-full items-center gap-4 rounded-card bg-white px-5 py-4 text-left ring-1 ring-line transition hover:ring-primary/50"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary-soft text-secondary">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M6 3.5h8L19 8.5v12H6z" /><path d="M13.5 3.5v5.5H19M9 13h6M9 16.5h6" />
                  </svg>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[16px] font-semibold tracking-tight">{t.name}</span>
                  <span className="block truncate text-[13px] text-faint">{t.fields.length} Felder{t.description ? ` · ${t.description}` : ""}</span>
                </span>
                <span className="shrink-0 text-line" aria-hidden>›</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {isLead && (
        <>
          <h3 className="mt-10 text-section font-bold tracking-tight">Start-Vorlagen</h3>
          <ul className="mt-3 flex flex-col gap-3">
            {builtins.map((b) => (
              <li key={b.key} className="flex items-center justify-between gap-3 rounded-card bg-white px-5 py-4 ring-1 ring-line">
                <div className="min-w-0">
                  <p className="font-semibold tracking-tight">{b.name}</p>
                  <p className="mt-0.5 text-[13px] text-faint">{b.description}</p>
                </div>
                {b.adopted ? (
                  <span className="shrink-0 rounded-full bg-live/10 px-3 py-1 text-[13px] font-semibold text-live">Übernommen</span>
                ) : (
                  <button
                    onClick={() => void adopt(b.key)}
                    disabled={busy}
                    className="shrink-0 rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
                  >
                    Übernehmen
                  </button>
                )}
              </li>
            ))}
          </ul>

          <h3 id="formular-erstellen" className="mt-10 scroll-mt-24 text-section font-bold tracking-tight">Eigene Vorlage</h3>
          <div className="mt-3 rounded-card bg-white p-5 ring-1 ring-line">
            <input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="Name, z. B. Schlüssel-Übergabe" className={inputCls} />
            <div className="mt-3 flex flex-col gap-2">
              {newFields.map((f, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <input
                    value={f.label}
                    onChange={(e) => setNewFields((prev) => prev.map((p, idx) => (idx === i ? { ...p, label: e.target.value } : p)))}
                    placeholder={`Feld ${i + 1}, z. B. Zustand`}
                    className="min-w-40 flex-1 rounded-2xl bg-white px-4 py-2.5 text-[15px] outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-primary/60"
                    aria-label={`Feld ${i + 1}`}
                  />
                  <select
                    value={f.type}
                    onChange={(e) => setNewFields((prev) => prev.map((p, idx) => (idx === i ? { ...p, type: e.target.value as FormFieldType } : p)))}
                    className="rounded-2xl bg-white px-3 py-2.5 text-[15px] outline-none ring-1 ring-line"
                    aria-label={`Feldtyp ${i + 1}`}
                  >
                    {(Object.keys(FIELD_TYPE_LABELS) as FormFieldType[]).map((t) => (
                      <option key={t} value={t}>{FIELD_TYPE_LABELS[t]}</option>
                    ))}
                  </select>
                  {f.type === "select" && (
                    <input
                      value={f.options}
                      onChange={(e) => setNewFields((prev) => prev.map((p, idx) => (idx === i ? { ...p, options: e.target.value } : p)))}
                      placeholder="Werte mit Komma"
                      className="min-w-40 flex-1 rounded-2xl bg-white px-4 py-2.5 text-[15px] outline-none ring-1 ring-line placeholder:text-faint focus:ring-2 focus:ring-primary/60"
                      aria-label={`Auswahl-Werte ${i + 1}`}
                    />
                  )}
                  <label className="flex items-center gap-1.5 text-[13px] font-medium text-soft">
                    <input
                      type="checkbox"
                      checked={f.required}
                      onChange={(e) => setNewFields((prev) => prev.map((p, idx) => (idx === i ? { ...p, required: e.target.checked } : p)))}
                    />
                    Pflicht
                  </label>
                  {newFields.length > 1 && (
                    <button onClick={() => setNewFields((prev) => prev.filter((_, idx) => idx !== i))} className="px-1 text-faint transition hover:text-danger" aria-label="Feld entfernen">✕</button>
                  )}
                </div>
              ))}
            </div>
            <button
              onClick={() => setNewFields((prev) => [...prev, { label: "", type: "text", options: "", required: false }])}
              className="mt-2 text-sm font-semibold text-primary transition hover:opacity-70"
            >
              + Feld
            </button>
            <div className="mt-4">
              <button
                onClick={createTemplate}
                disabled={busy || !newName.trim() || !newFields.some((f) => f.label.trim())}
                className="rounded-full bg-primary px-6 py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50"
              >
                Vorlage anlegen
              </button>
            </div>
          </div>

          {templates.length > 0 && (
            <>
              <h3 className="mt-10 text-section font-bold tracking-tight">Vorlagen der Firma</h3>
              <ul className="mt-3 flex flex-col">
                {templates.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 border-b border-divider py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold tracking-tight">{t.name}</span>
                      <span className="block text-[13px] text-faint">{t.fields.length} Felder · {t.active ? "aktiv" : "deaktiviert"}</span>
                    </span>
                    <button
                      onClick={() => void toggleTemplate(t)}
                      disabled={busy}
                      className="shrink-0 rounded-full bg-fill px-4 py-2 text-[13px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
                    >
                      {t.active ? "Deaktivieren" : "Aktivieren"}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </>
      )}

      <h3 className="mt-10 text-section font-bold tracking-tight">{isLead ? "Einreichungen" : "Meine Einreichungen"}</h3>
      {isLead && submissions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilter("all")}
            className={`rounded-full px-4 py-2 text-[13px] font-semibold transition ${filter === "all" ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"}`}
          >
            Alle
          </button>
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`rounded-full px-4 py-2 text-[13px] font-semibold transition ${filter === t.id ? "bg-ink text-white" : "bg-fill text-soft hover:text-ink"}`}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      {visibleSubmissions.length === 0 ? (
        <EmptyState title="Noch keine Einreichungen." />
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {visibleSubmissions.map((s) => {
            const tpl = templateById.get(s.templateId);
            return (
              <li key={s.id} className="rounded-card bg-white px-5 py-4 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{s.templateName}</span>
                  <span className="shrink-0 text-[13px] text-faint">{dateLabel(s.createdAt)} · {timeLabel(s.createdAt)} Uhr</span>
                </div>
                <p className="mt-1 text-[13px] text-faint">
                  {isLead ? `${s.byName} · ` : ""}{s.site ? s.site : ""}
                </p>
                <dl className="mt-3 flex flex-col gap-1.5">
                  {(tpl?.fields || []).map((f) => (
                    <div key={f.id} className="flex gap-3 text-sm">
                      <dt className="w-36 shrink-0 font-medium text-soft">{f.label}</dt>
                      <dd className="min-w-0 flex-1">{s.values[f.id] || "—"}</dd>
                    </div>
                  ))}
                  {!tpl &&
                    Object.entries(s.values).map(([k, v]) => (
                      <div key={k} className="flex gap-3 text-sm">
                        <dt className="w-36 shrink-0 font-medium text-soft">Feld</dt>
                        <dd className="min-w-0 flex-1">{v || "—"}</dd>
                      </div>
                    ))}
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
