"use client";

import { useEffect, useMemo, useState } from "react";
import {
  TEMPLATES,
  fillTemplate,
  prefillValues,
  templateById,
  type DocTemplate,
  type SavedDoc,
} from "@/lib/templates";
import type { JobSite } from "@/lib/types";
import { sendForSigning } from "./Agreements";
import Sheet from "./Sheet";
import { DateInput } from "./TimeField";

/**
 * Vorlagen (13.12.2026, Stefan: „Verträge sogar selbst Vorlagen anbieten,
 * auch Angebote. Bearbeitbare Vorlagen mit der AI."). Eine Fläche: Vorlage
 * wählen, Felder ausfüllen (aus Firma und Objekt vorbelegt), den Text frei
 * bearbeiten, mit der KI anpassen, als PDF laden oder speichern.
 * Der Text folgt den Feldern, bis man ihn selbst ändert.
 */

const field =
  "block w-full min-w-0 max-w-full appearance-none rounded-2xl bg-fill px-4 py-3.5 text-[16px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-faint focus:ring-2 focus:ring-ink/40";

function siteAddress(s: JobSite): string | undefined {
  const parts = [s.street, [s.zip, s.city].filter(Boolean).join(" ")].filter(Boolean);
  return parts.length ? parts.join(", ") : s.address;
}

async function download(title: string, text: string): Promise<string | null> {
  const r = await fetch("/api/templates/pdf", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ title, text }),
  }).catch(() => null);
  if (!r?.ok) {
    const d = r ? await r.json().catch(() => ({})) : {};
    return d.error || "Das PDF konnte nicht erstellt werden.";
  }
  if (!(r.headers.get("Content-Type") || "").includes("pdf")) return "Das PDF konnte nicht erstellt werden.";
  const blob = await r.blob();
  const name = /filename="([^"]+)"/.exec(r.headers.get("Content-Disposition") || "")?.[1] || "dokument.pdf";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return null;
}

export default function TemplatesSheet({
  open,
  onClose,
  doc,
  companyName,
  sites,
  onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** Gespeichertes Dokument zum Weiterbearbeiten, sonst neu aus Vorlage. */
  doc?: SavedDoc | null;
  companyName?: string;
  sites: JobSite[];
  onSaved: () => void | Promise<void>;
}) {
  const [templateId, setTemplateId] = useState(TEMPLATES[0].id);
  const [values, setValues] = useState<Record<string, string>>({});
  const [text, setText] = useState("");
  const [dirty, setDirty] = useState(false);
  const [docId, setDocId] = useState<string | null>(null);
  const [instruction, setInstruction] = useState("");
  const [before, setBefore] = useState<string | null>(null);
  const [busy, setBusy] = useState<"" | "ai" | "pdf" | "save" | "delete">("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);

  const t: DocTemplate = templateById(templateId) || TEMPLATES[0];

  // Beim Öffnen: gespeichertes Dokument laden oder die erste Vorlage vorbelegen.
  useEffect(() => {
    if (!open) return;
    setError("");
    setNote("");
    setInstruction("");
    setBefore(null);
    setConfirmDelete(false);
    if (doc) {
      setTemplateId(doc.templateId);
      setValues(doc.values || {});
      setText(doc.text);
      setDirty(true);
      setDocId(doc.id);
    } else {
      pick(TEMPLATES[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, doc]);

  function pick(id: string) {
    const next = templateById(id) || TEMPLATES[0];
    const site = sites.length === 1 ? { name: sites[0].name, address: siteAddress(sites[0]) } : null;
    const v = prefillValues(next, { company: companyName, site });
    setTemplateId(next.id);
    setValues(v);
    setText(fillTemplate(next.body, v, next.fields));
    setDirty(false);
    setDocId(null);
    setBefore(null);
    setError("");
    setNote("");
  }

  function applyValues(patch: Record<string, string>) {
    const nextValues = { ...values, ...patch };
    setValues(nextValues);
    if (!dirty) setText(fillTemplate(t.body, nextValues, t.fields));
  }

  const setValue = (key: string, v: string) => applyValues({ [key]: v });

  function applySite(s: JobSite) {
    const addr = siteAddress(s);
    applyValues({ objekt: s.name, ...(addr ? { objekt_adresse: addr } : {}) });
  }

  const title = useMemo(() => {
    const who = values.kunde || values.mitarbeiter || values.objekt;
    return who ? `${t.title} ${who}` : t.title;
  }, [t, values]);

  async function adapt() {
    if (!instruction.trim() || busy) return;
    setBusy("ai");
    setError("");
    setNote("");
    const r = await fetch("/api/templates/ai", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, instruction, templateId: t.id }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok || typeof d.text !== "string") {
      setError(d.error || "Die KI ist gerade nicht erreichbar. Der Text bleibt unverändert.");
      return;
    }
    setBefore(text);
    setText(d.text);
    setDirty(true);
    setInstruction("");
    setNote("Angepasst. Lies den Text bitte einmal durch.");
  }

  async function pdf() {
    if (busy) return;
    setBusy("pdf");
    setError("");
    const err = await download(title, text);
    setBusy("");
    if (err) setError(err);
  }

  async function save() {
    if (busy) return;
    setBusy("save");
    setError("");
    setNote("");
    const r = await fetch("/api/templates/docs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: docId || undefined, templateId: t.id, title, text, values }),
    }).catch(() => null);
    const d = r ? await r.json().catch(() => ({})) : {};
    setBusy("");
    if (!r?.ok) {
      setError(d.error || "Speichern hat nicht geklappt.");
      return;
    }
    setDocId(d.doc?.id || docId);
    setDirty(true);
    setNote(d.contractNote ? `Gespeichert. ${d.contractNote}` : "Gespeichert.");
    await onSaved();
  }

  async function remove() {
    if (!docId || busy) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setBusy("delete");
    const r = await fetch(`/api/templates/docs?id=${docId}`, { method: "DELETE" }).catch(() => null);
    setBusy("");
    if (!r?.ok) {
      setError("Löschen hat nicht geklappt.");
      return;
    }
    await onSaved();
    onClose();
  }

  return (
    <Sheet open={open} onClose={onClose} label="Vorlagen" size="lg">
      <div className="docs-sheet flex flex-col gap-5 pb-2">
        <h2 className="pr-12 text-[24px] font-extrabold leading-tight tracking-tight">{doc ? doc.title : t.title}</h2>

        {!doc && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="tablist" aria-label="Vorlage wählen">
            {TEMPLATES.map((x) => (
              <button
                key={x.id}
                type="button"
                role="tab"
                aria-selected={x.id === t.id}
                onClick={() => pick(x.id)}
                className={`shrink-0 rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors ${x.id === t.id ? "sel-on" : "bg-fill text-soft"}`}
              >
                {x.title}
              </button>
            ))}
          </div>
        )}

        <p className="text-[15px] font-medium text-soft">{t.summary}</p>
        <p className="docs-notice rounded-2xl px-4 py-3 text-[15px] font-semibold">{t.notice}</p>

        {sites.length > 1 && t.fields.some((f) => f.key === "objekt") && (
          <div className="flex flex-wrap gap-2">
            {sites.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => applySite(s)}
                className={`rounded-full px-4 py-2.5 text-[15px] font-semibold transition-colors ${values.objekt === s.name ? "sel-on" : "bg-fill text-soft"}`}
              >
                {s.name}
              </button>
            ))}
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          {t.fields.map((f) => (
            <label key={f.key} className="block min-w-0">
              <span className="mb-1.5 block px-1 text-[14px] font-semibold text-soft">{f.label}</span>
              {f.type === "date" ? (
                <DateInput value={values[f.key] || ""} onChange={(e) => setValue(f.key, e.target.value)} className={field} />
              ) : (
                <input
                  value={values[f.key] || ""}
                  onChange={(e) => setValue(f.key, e.target.value)}
                  inputMode={f.type === "money" ? "decimal" : f.type === "number" ? "numeric" : undefined}
                  placeholder={f.placeholder}
                  className={field}
                />
              )}
            </label>
          ))}
        </div>

        {dirty && (
          <button
            type="button"
            onClick={() => {
              setBefore(text);
              setText(fillTemplate(t.body, values, t.fields));
              setDirty(false);
              setNote("Text neu aus den Feldern erstellt. Rückgängig geht unten.");
            }}
            className="docs-link self-start"
          >
            Text neu aus den Feldern erstellen
          </button>
        )}

        <textarea
          value={text}
          onChange={(e) => {
            setText(e.target.value);
            setDirty(true);
          }}
          rows={16}
          spellCheck
          aria-label="Text des Dokuments"
          className="docs-text block w-full resize-y rounded-2xl bg-fill px-4 py-4 text-[15px] font-medium leading-relaxed text-ink outline-none focus:ring-2 focus:ring-ink/40"
        />

        <div className="docs-ai rounded-[22px] p-4">
          <textarea
            value={instruction}
            onChange={(e) => setInstruction(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) void adapt();
            }}
            rows={2}
            placeholder="Was soll die KI ändern? z. B. 3 Stunden pro Woche, Kündigungsfrist 4 Wochen"
            aria-label="Anweisung an die KI"
            className="block w-full resize-none bg-transparent text-[16px] font-semibold text-ink outline-none placeholder:font-medium placeholder:text-soft"
          />
          <div className="mt-3 flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!instruction.trim() || busy !== ""}
              onClick={() => void adapt()}
              className="docs-ai-btn rounded-full px-5 py-2.5 text-[15px] font-bold disabled:opacity-50"
            >
              {busy === "ai" ? "KI schreibt …" : "Mit KI anpassen"}
            </button>
            {before !== null && (
              <button
                type="button"
                onClick={() => {
                  setText(before);
                  setBefore(null);
                  setDirty(true);
                  setNote("Zurückgenommen.");
                }}
                className="docs-link"
              >
                Rückgängig
              </button>
            )}
          </div>
        </div>

        {error && <p className="px-1 text-[15px] font-semibold text-danger">{error}</p>}
        {note && !error && <p className="px-1 text-[15px] font-semibold text-soft">{note}</p>}

        <div className="flex flex-col gap-2">
          <button
            type="button"
            disabled={busy !== "" || !text.trim()}
            onClick={() => { onClose(); window.setTimeout(() => sendForSigning({ title, text, templateId: t.id }), 280); }}
            className="flex h-[52px] items-center justify-center rounded-full bg-ink text-[16px] font-bold text-paper transition active:opacity-80 disabled:opacity-50"
          >
            Zum Unterschreiben schicken
          </button>
          <button
            type="button"
            disabled={busy !== "" || !text.trim()}
            onClick={() => void pdf()}
            className="flex h-12 items-center justify-center rounded-full bg-fill text-[15.5px] font-bold text-ink transition active:opacity-80 disabled:opacity-50"
          >
            {busy === "pdf" ? "PDF wird erstellt …" : "Als PDF laden"}
          </button>
          <button
            type="button"
            disabled={busy !== "" || !text.trim()}
            onClick={() => void save()}
            className="flex h-12 items-center justify-center rounded-full bg-fill text-[15.5px] font-bold text-ink transition active:opacity-80 disabled:opacity-50"
          >
            {busy === "save" ? "Wird gespeichert …" : docId ? "Änderungen speichern" : t.kind === "arbeitsvertrag" ? "Speichern" : t.kind === "angebot" ? "Als Angebot speichern" : "Als Vertrag speichern"}
          </button>
          {docId && (
            <button
              type="button"
              disabled={busy !== ""}
              onClick={() => void remove()}
              className="flex h-11 items-center justify-center rounded-full text-[15px] font-bold text-danger transition active:opacity-70"
            >
              {confirmDelete ? "Wirklich löschen?" : "Dokument löschen"}
            </button>
          )}
        </div>
      </div>
    </Sheet>
  );
}
