"use client";

/**
 * Dokumente (Bündel 10): Datei-Bereich der Firma. Der Admin lädt
 * Verträge, Nachweise und Anleitungen je Objekt hoch und wählt die
 * Freigabe (Team / Auftraggeber / Alle); Kräfte und Clients sehen
 * nur ihre Dokumente. Die Vertrags-Stammdaten (Sätze, Laufzeiten)
 * bleiben der eigene Bereich „Verträge" daneben.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DOCUMENT_VISIBILITY_LABELS,
  type CompanyDocument,
  type DocumentVisibility,
  type JobSite,
} from "@/lib/types";
import { EmptyState, ErrorNote, SkeletonRows } from "./UiStates";

const inputCls =
  "w-full rounded-2xl bg-fill px-4 py-3 text-base outline-none placeholder:text-faint focus:ring-2 focus:ring-primary/60";
const labelCls = "mb-1.5 block text-[13px] font-semibold text-soft";

function sizeLabel(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`;
}

function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric" });
}

export default function DocumentsView() {
  const [documents, setDocuments] = useState<CompanyDocument[] | null>(null);
  const [sites, setSites] = useState<JobSite[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [hasCompany, setHasCompany] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [fileName, setFileName] = useState("");
  const [fileData, setFileData] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", siteId: "", visibility: "team" as DocumentVisibility });
  const fileRef = useRef<HTMLInputElement | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/documents", { cache: "no-store" }).catch(() => null);
    if (!res?.ok) {
      setDocuments([]);
      return;
    }
    const data = await res.json();
    setDocuments(data.documents || []);
    setSites(data.company?.sites || []);
    setHasCompany(Boolean(data.company));
    setIsAdmin(data.me?.role === "lead");
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function pickFile(file: File | undefined) {
    if (!file) return;
    setError(null);
    if (file.size > 4_200_000) {
      setError("Die Datei ist zu groß (max. 4 MB).");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setFileData(String(reader.result || ""));
      setFileName(file.name);
      setForm((f) => ({ ...f, title: f.title || file.name.replace(/\.[^.]+$/, "") }));
    };
    reader.readAsDataURL(file);
  }

  async function upload() {
    if (!fileData || !form.title.trim() || busy) return;
    setBusy(true);
    setError(null);
    const res = await fetch("/api/documents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: form.title.trim(),
        fileName,
        file: fileData,
        siteId: form.siteId || undefined,
        visibility: form.visibility,
      }),
    }).catch(() => null);
    setBusy(false);
    if (!res?.ok) {
      setError((res && (await res.json().catch(() => null))?.error) || "Hochladen ging nicht.");
      return;
    }
    setShowForm(false);
    setFileData(null);
    setFileName("");
    setForm({ title: "", siteId: "", visibility: "team" });
    await load();
  }

  async function remove(d: CompanyDocument) {
    if (!window.confirm(`„${d.title}" löschen?`)) return;
    await fetch("/api/documents", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id: d.id }),
    }).catch(() => undefined);
    await load();
  }

  if (!hasCompany && documents !== null) {
    return <EmptyState title="Noch keine Firma. Dokumente gehören zu deiner Firma." />;
  }

  return (
    <div>
      {isAdmin && !showForm && (
        <button
          onClick={() => setShowForm(true)}
          className="press flex w-full items-center justify-center gap-2 rounded-full bg-primary py-3.5 text-base font-semibold text-white hover:bg-primary/80"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
            <path d="M12 5v14M5 12h14" />
          </svg>
          Dokument hochladen
        </button>
      )}

      {showForm && isAdmin && (
        <section className="rounded-card p-5 ring-1 ring-line">
          <h3 className="text-section font-bold tracking-tight">Neues Dokument</h3>
          <div className="mt-4 flex flex-col gap-3.5">
            <div>
              <label className={labelCls}>Datei</label>
              <input
                ref={fileRef}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,.webp,.txt,.doc,.docx,.xls,.xlsx"
                className="hidden"
                onChange={(e) => pickFile(e.target.files?.[0])}
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="w-full rounded-2xl bg-fill px-4 py-3 text-left text-base transition hover:bg-line"
              >
                {fileName || <span className="text-faint">Datei wählen (PDF, Bild, Office)</span>}
              </button>
            </div>
            <div>
              <label className={labelCls} htmlFor="doc-title">Titel</label>
              <input id="doc-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="z. B. Wartungsnachweis 2026" className={inputCls} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={labelCls} htmlFor="doc-site">Objekt</label>
                <select id="doc-site" value={form.siteId} onChange={(e) => setForm({ ...form, siteId: e.target.value })} className={inputCls}>
                  <option value="">Alle Objekte</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>{s.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className={labelCls} htmlFor="doc-vis">Sichtbar für</label>
                <select id="doc-vis" value={form.visibility} onChange={(e) => setForm({ ...form, visibility: e.target.value as DocumentVisibility })} className={inputCls}>
                  {(Object.keys(DOCUMENT_VISIBILITY_LABELS) as DocumentVisibility[]).map((v) => (
                    <option key={v} value={v}>{DOCUMENT_VISIBILITY_LABELS[v]}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>
          {error && <ErrorNote>{error}</ErrorNote>}
          <div className="mt-5 flex gap-2">
            <button onClick={() => setShowForm(false)} className="flex-1 rounded-full bg-fill py-3 text-base font-semibold transition hover:bg-line">
              Abbrechen
            </button>
            <button onClick={() => void upload()} disabled={busy || !fileData || !form.title.trim()} className="flex-1 rounded-full bg-primary py-3 text-base font-semibold text-white transition hover:bg-primary/80 disabled:opacity-50">
              {busy ? "Lädt hoch …" : "Hochladen"}
            </button>
          </div>
        </section>
      )}

      <div className="mt-6 flex flex-col gap-3">
        {documents === null && <SkeletonRows rows={3} />}
        {documents?.length === 0 && (
          <EmptyState title={isAdmin ? "Keine Dokumente. Lade das erste Dokument hoch." : "Keine Dokumente. Für dich ist noch nichts freigegeben."} />
        )}
        {documents?.map((d) => (
          <article key={d.id} className="rounded-card bg-white px-5 py-4 ring-1 ring-line">
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-secondary-soft text-secondary">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
                  <path d="M13.5 3H7A2.5 2.5 0 0 0 4.5 5.5v13A2.5 2.5 0 0 0 7 21h10a2.5 2.5 0 0 0 2.5-2.5V9.5L13.5 3Zm4.2 8H14a1 1 0 0 1-1-1V6.3L17.7 11Z" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[16px] font-semibold tracking-tight">{d.title}</p>
                <p className="mt-0.5 truncate text-[13px] text-faint">
                  {d.siteName ? `${d.siteName} · ` : ""}
                  {sizeLabel(d.sizeBytes)} · {dateLabel(d.createdAt)}
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-fill px-2.5 py-1 text-[11px] font-semibold text-soft">
                {DOCUMENT_VISIBILITY_LABELS[d.visibility]}
              </span>
            </div>
            <div className="mt-3 flex gap-2">
              <a
                href={d.fileUrl}
                target="_blank"
                rel="noreferrer"
                download={d.fileName}
                className="rounded-full bg-primary px-4 py-2 text-[13px] font-semibold text-white transition hover:bg-primary/80"
              >
                Öffnen
              </a>
              {isAdmin && (
                <button onClick={() => void remove(d)} className="rounded-full bg-fill px-4 py-2 text-[13px] font-semibold text-danger transition hover:bg-danger/10">
                  Löschen
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
