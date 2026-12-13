"use client";

import { useState } from "react";

/**
 * Downloads im Konto (Stefan, 13.12.2026): jeder Bericht als PDF zum
 * Laden oder direkt zum Teilen (Teilen-Blatt des Geräts: Mail, WhatsApp,
 * Dateien …). Alles kommt von /api/export/pdf und gilt nur für das
 * eigene Konto. iOS verlangt fürs Teilen einen frischen Tipp: Dauert das
 * Erstellen zu lange, steht danach „Jetzt teilen“ bereit.
 */

export type PdfKind = "times" | "history" | "protocol" | "security";

export type PdfItem = {
  kind: PdfKind;
  title: string;
  icon: string;
  query?: string;
  file: string;
};

function hrefOf(item: PdfItem) {
  return `/api/export/pdf?kind=${item.kind}${item.query ? `&${item.query}` : ""}`;
}

export function PdfRow({ item }: { item: PdfItem }) {
  const [state, setState] = useState<"idle" | "busy" | "ready" | "error">("idle");
  const [file, setFile] = useState<File | null>(null);

  const [saving, setSaving] = useState(false);

  /** Holt das PDF und prüft, dass wirklich eines kam — nie eine
   *  Fehlermeldung als Datei speichern (13.12.2026). */
  async function fetchPdf(): Promise<Blob | null> {
    const res = await fetch(hrefOf(item), { cache: "no-store" }).catch(() => null);
    if (!res?.ok) return null;
    const type = res.headers.get("Content-Type") || "";
    if (!type.includes("pdf")) return null;
    const blob = await res.blob().catch(() => null);
    return blob && blob.size > 0 ? blob : null;
  }

  function failed() {
    setState("error");
    window.setTimeout(() => setState("idle"), 2600);
  }

  async function save() {
    if (saving) return;
    setSaving(true);
    const blob = await fetchPdf();
    setSaving(false);
    if (!blob) return failed();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = item.file;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  async function share() {
    if (state === "busy") return;
    if (state === "ready" && file) {
      try {
        await navigator.share({ files: [file], title: item.title });
      } catch {}
      setState("idle");
      setFile(null);
      return;
    }
    setState("busy");
    const blob = await fetchPdf();
    if (!blob) return failed();
    const f = new File([blob], item.file, { type: "application/pdf" });
    const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [f] });
    if (!canShare) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = item.file;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 4000);
      setState("idle");
      return;
    }
    try {
      await navigator.share({ files: [f], title: item.title });
      setState("idle");
    } catch (e) {
      if ((e as DOMException)?.name === "NotAllowedError") {
        setFile(f);
        setState("ready");
      } else setState("idle");
    }
  }

  return (
    <li className="flex items-center gap-3 py-2.5 sm:gap-3.5">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={item.icon} alt="" className="h-10 w-10 shrink-0 object-contain" />
      <span className="min-w-0 flex-1 text-[17px] font-bold leading-[1.2] tracking-[-0.02em] break-words sm:truncate">
        {state === "error" ? "Gerade nicht möglich" : item.title}
      </span>
      <button
        type="button"
        onClick={() => void save()}
        aria-label={`${item.title} als PDF laden`}
        className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-fill text-ink transition active:scale-90"
      >
        {saving ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 4v11M7 10.5 12 15.5l5-5M5 20h14" />
          </svg>
        )}
      </button>
      <button
        type="button"
        onClick={() => void share()}
        aria-label={`${item.title} teilen`}
        className={`flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-[15px] sm:px-4 font-bold transition active:scale-95 ${
          state === "ready" ? "bg-ink text-paper" : "bg-fill text-ink"
        }`}
      >
        {state === "busy" ? (
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
        ) : (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M12 15V4M7.5 8.5 12 4l4.5 4.5M6 12v7a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-7" />
          </svg>
        )}
        <span className={state === "ready" ? "" : "hidden sm:inline"}>{state === "ready" ? "Jetzt teilen" : "Teilen"}</span>
      </button>
    </li>
  );
}

function monthRange(offset: number) {
  const d = new Date();
  const first = new Date(d.getFullYear(), d.getMonth() + offset, 1);
  const last = offset === 0 ? d : new Date(d.getFullYear(), d.getMonth() + offset + 1, 0);
  const f = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const name = first.toLocaleDateString("de-DE", { month: "long" });
  return { from: f(first), to: f(last), name };
}

/** Die Berichte eines Kontos. `only` wählt aus, welche Zeilen erscheinen. */
export function accountPdfItems(only?: PdfKind[]): PdfItem[] {
  const now = monthRange(0);
  const prev = monthRange(-1);
  const all: (PdfItem & { group: PdfKind })[] = [
    { group: "times", kind: "times", title: `Stundenzettel ${now.name}`, icon: "/icons3d/uhr.png", query: `from=${now.from}&to=${now.to}`, file: `stundenzettel-${now.from.slice(0, 7)}.pdf` },
    { group: "times", kind: "times", title: `Stundenzettel ${prev.name}`, icon: "/icons3d/uhr.png", query: `from=${prev.from}&to=${prev.to}`, file: `stundenzettel-${prev.from.slice(0, 7)}.pdf` },
    { group: "history", kind: "history", title: "Verlauf aller Schichten", icon: "/icons3d/kalender.png", file: "verlauf.pdf" },
    { group: "protocol", kind: "protocol", title: "Protokoll", icon: "/icons3d/dokumente.png", file: "protokoll.pdf" },
    { group: "security", kind: "security", title: "Sicherheits\u00ADbericht", icon: "/icons3d/kontrolle.png", file: "sicherheit.pdf" },
  ];
  return all.filter((i) => !only || only.includes(i.group));
}

export default function AccountDownloads({ only, className = "" }: { only?: PdfKind[]; className?: string }) {
  return (
    <ul className={`mom-card flex flex-col rounded-[26px] px-4 py-1.5 ${className}`}>
      {accountPdfItems(only).map((i) => (
        <PdfRow key={`${i.kind}-${i.title}`} item={i} />
      ))}
    </ul>
  );
}
