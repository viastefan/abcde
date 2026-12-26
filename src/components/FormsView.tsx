"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { FormFieldType, FormSubmission, FormTemplate } from "@/lib/types";
import PageHero from "./PageHero";
import { EmptyState, SkeletonRows } from "./UiStates";
import { useDetailLevel } from "@/lib/detail-nav";
import NelloFill, { str } from "./NelloFill";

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
  useDetailLevel(Boolean(fillTemplate), () => setFillTemplate(null));
  const [values, setValues] = useState<Record<string, string | boolean>>({});
  const [site, setSite] = useState("");
  const [filter, setFilter] = useState<string>("all");
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState("");
  // Vorlagen-Editor (Admin)
  const [newName, setNewName] = useState("");
  const [newFields, setNewFields] = useState<DraftField[]>([{ label: "", type: "text", options: "", required: false }]);

  const [broken, setBroken] = useState(false);
  const load = useCallback(async () => {
    const res = await fetch("/api/forms", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) { setBroken(true); return; }
    setBroken(false);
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

  if (hasCompany === null) return broken ? <EmptyState icon="dokumente" title="Das konnte nicht geladen werden." actionLabel="Noch einmal" onAction={() => void load()} /> : <SkeletonRows rows={3} />;
  if (!hasCompany) return <EmptyState icon="dokumente" title="Formulare gehören zu deiner Firma." />;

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
        <h2 className="page-title">{fillTemplate.name}</h2>
        {fillTemplate.description && <p className="mt-1 text-[15px] leading-[1.5] text-soft">{fillTemplate.description}</p>}
        <div className="mt-5 flex flex-col gap-4">
          <NelloFill topic="formular" example="" form={fillTemplate.fields.map((f) => ({ id: f.id, label: f.label, type: f.type, options: f.options }))} known={Object.fromEntries(Object.entries(values).filter(([, v]) => v !== ""))}
            onFields={(f) => setValues((v) => ({ ...v, ...Object.fromEntries(fillTemplate.fields.flatMap((x): [string, string | boolean][] => (typeof f[x.id] === "boolean" ? [[x.id, f[x.id] as boolean]] : str(f, x.id) ? [[x.id, str(f, x.id)]] : []))) }))} />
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
                    values[f.id] === true ? "sel-on" : "bg-white ring-line"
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
        {hint && <p className="mt-3 text-[14px] text-danger">{hint}</p>}
        <button
          onClick={submitForm}
          disabled={busy}
          className="mt-6 w-full rounded-full bg-ink px-6 py-3 text-base font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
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
      {hint && <p className="text-[14px] font-medium text-live">{hint}</p>}

      {activeTemplates.length === 0 && (
        <PageHero icon="formular" title={isLead ? "Das erste Formular" : "Noch keine Formulare"} text={isLead ? "Nimm eine fertige Vorlage oder bau deine eigene. Das Team füllt sie am Handy aus." : "Sobald die Leitung eins anlegt, füllst du es hier aus."} />
      )}
      {activeTemplates.length > 0 && <h3 className="pg-h">Ausfüllen</h3>}
      <ul className="fo-grid">
        {activeTemplates.map((t) => (
          <li key={t.id}>
            <button type="button" className="fo" onClick={() => { setFillTemplate(t); setValues({}); setHint(""); }}>
              <span className="fo-sheet" aria-hidden>{t.fields.slice(0, 4).map((x, i) => <i key={i} />)}</span>
              <b>{t.name}</b>
              <span>{t.description || `${t.fields.length} Felder`}</span>
            </button>
          </li>
        ))}
      </ul>

      {isLead && (
        <>
          {builtins.some((b) => !b.adopted) && <h3 className="pg-h">Fertige Vorlagen</h3>}
          <ul className="fo-grid">
            {builtins.filter((b) => !b.adopted).map((b) => (
              <li key={b.key}>
                <button type="button" className="fo is-new" disabled={busy} onClick={() => void adopt(b.key)}>
                  <span className="fo-sheet" aria-hidden><i /><i /><i /><em>+</em></span>
                  <b>{b.name}</b>
                  <span>{b.description.replace(/ — /g, ": ")}</span>
                </button>
              </li>
            ))}
          </ul>

          <h3 id="formular-erstellen" className="pg-h scroll-mt-24">Eigene Vorlage</h3>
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
                  <label className="flex items-center gap-1.5 text-[14px] font-medium text-soft">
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
                className="rounded-full bg-ink px-6 py-3 text-base font-semibold text-paper transition hover:opacity-90 disabled:opacity-50"
              >
                Vorlage anlegen
              </button>
            </div>
          </div>

          {templates.length > 0 && (
            <>
              <h3 className="pg-h">Vorlagen der Firma</h3>
              <ul className="mt-3 flex flex-col">
                {templates.map((t) => (
                  <li key={t.id} className="flex items-center justify-between gap-3 py-3">
                    <span className="min-w-0">
                      <span className="block truncate text-[15px] font-semibold tracking-tight">{t.name}</span>
                      <span className="block text-[14px] text-faint">{t.fields.length} Felder · {t.active ? "aktiv" : "deaktiviert"}</span>
                    </span>
                    <button
                      onClick={() => void toggleTemplate(t)}
                      disabled={busy}
                      className="shrink-0 rounded-full bg-fill px-4 py-2 text-[14px] font-semibold text-soft transition hover:text-ink disabled:opacity-50"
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

      <h3 className="pg-h">{isLead ? "Einreichungen" : "Meine Einreichungen"}</h3>
      {isLead && submissions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          <button
            onClick={() => setFilter("all")}
            className={`rounded-full px-4 py-2 text-[14px] font-semibold transition ${filter === "all" ? "sel-on" : "bg-fill text-soft hover:text-ink"}`}
          >
            Alle
          </button>
          {templates.map((t) => (
            <button
              key={t.id}
              onClick={() => setFilter(t.id)}
              className={`rounded-full px-4 py-2 text-[14px] font-semibold transition ${filter === t.id ? "sel-on" : "bg-fill text-soft hover:text-ink"}`}
            >
              {t.name}
            </button>
          ))}
        </div>
      )}
      {visibleSubmissions.length === 0 ? (
        <p className="mt-2 text-[16px] font-semibold text-soft">Noch keine.</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {visibleSubmissions.map((s) => {
            const tpl = templateById.get(s.templateId);
            return (
              <li key={s.id} className="rounded-card bg-white px-5 py-4 ring-1 ring-line">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-semibold tracking-tight">{s.templateName}</span>
                  <span className="shrink-0 text-[14px] text-faint">{dateLabel(s.createdAt)} · {timeLabel(s.createdAt)} Uhr</span>
                </div>
                <p className="mt-1 text-[14px] text-faint">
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
