"use client";

import { useEffect, useRef, useState } from "react";
import Sheet from "@/components/Sheet";
import LeadHeading from "@/components/LeadHeading";
import { downscale } from "@/lib/photo";

/**
 * Objektbild wählen (Stefan, 14.12.2026): eigenes Foto, Link zu einem
 * Bild oder die Straßenansicht zur Adresse. Eine Hauptaktion je Weg,
 * Vorschau oben, Fehler in klaren Sätzen.
 */
type Mode = "upload" | "link" | "street" | "remove";

export default function ObjectPhotoSheet({
  open,
  onClose,
  name,
  address,
  imageUrl,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  address?: string;
  imageUrl?: string;
  onChange: (url: string | null) => void;
}) {
  const [busy, setBusy] = useState<Mode | null>(null);
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [linkOpen, setLinkOpen] = useState(false);
  const file = useRef<HTMLInputElement | null>(null);
  const linkInput = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      setError("");
      setLink("");
      setLinkOpen(false);
      setBusy(null);
    }
  }, [open]);
  useEffect(() => {
    if (linkOpen) linkInput.current?.focus();
  }, [linkOpen]);

  async function send(mode: Mode, extra: Record<string, string> = {}) {
    setBusy(mode);
    setError("");
    const res = await fetch("/api/sites/image", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, mode, ...extra }),
    }).catch(() => null);
    const data = (await res?.json().catch(() => null)) as { imageUrl?: string | null; error?: string } | null;
    setBusy(null);
    if (!res?.ok) {
      setError(data?.error || "Das hat nicht geklappt. Bitte gleich noch einmal.");
      return;
    }
    onChange(data?.imageUrl || null);
    onClose();
  }

  async function pick(f: File | undefined) {
    if (!f) return;
    if (!f.type.startsWith("image/")) {
      setError("Bitte ein Foto wählen (JPG, PNG oder HEIC).");
      return;
    }
    setBusy("upload");
    const dataUrl = await downscale(f, 1600, 0.84).catch(() => null);
    if (!dataUrl) {
      setBusy(null);
      setError("Dieses Foto ließ sich nicht lesen.");
      return;
    }
    await send("upload", { dataUrl });
  }

  const linkOk = /^https:\/\/\S+\.\S+/.test(link.trim());

  return (
    <Sheet open={open} onClose={onClose} label="Objektbild">
      <div className="ophoto px-1 pb-2">
        <div className="ophoto-preview" aria-hidden={!imageUrl}>
          {imageUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={imageUrl} alt={`Bild von ${name}`} />
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src="/icons3d/objekte.png" alt="" className="ophoto-empty" />
          )}
        </div>
        <LeadHeading
          as="h2"
          size="md"
          className="mt-5 pr-10"
          strong={imageUrl ? "Bild ändern." : "Bild für das Objekt."}
          soft="Dein Team erkennt das Objekt daran sofort, in Plan, Aufgaben und Kalender."
        />

        <div className="mt-5 flex flex-col gap-2.5">
          <input ref={file} type="file" accept="image/*" className="sr-only" tabIndex={-1} onChange={(e) => void pick(e.target.files?.[0])} />
          <Option
            icon="kontrolle"
            title="Foto hochladen"
            soft="Vom Handy oder Computer."
            busy={busy === "upload"}
            disabled={!!busy}
            onClick={() => file.current?.click()}
          />
          <Option
            icon="rundgang"
            title="Straßenansicht holen"
            soft={address ? address : "Dafür braucht das Objekt eine Adresse."}
            busy={busy === "street"}
            disabled={!!busy || !address}
            onClick={() => void send("street", { address: address || "" })}
          />
          <div className={`ophoto-link ${linkOpen ? "is-open" : ""}`}>
            <Option icon="dokumente" title="Bild per Link" soft="Adresse eines Bildes einfügen." disabled={!!busy} onClick={() => setLinkOpen((v) => !v)} />
            {linkOpen && (
              <form
                className="ophoto-linkrow"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (linkOk && !busy) void send("link", { url: link.trim() });
                }}
              >
                <input
                  ref={linkInput}
                  type="url"
                  inputMode="url"
                  value={link}
                  onChange={(e) => setLink(e.target.value)}
                  placeholder="https://…/bild.jpg"
                  className="ophoto-input"
                  aria-label="Link zum Bild"
                />
                <button type="submit" disabled={!linkOk || !!busy} className="ophoto-go">
                  {busy === "link" ? <span className="ophoto-spin" aria-label="Lädt" /> : "Übernehmen"}
                </button>
              </form>
            )}
          </div>
        </div>

        {error && (
          <p role="alert" className="mt-4 text-[15px] font-semibold text-[#43576d] dark:text-[#405368]">
            {error}
          </p>
        )}

        {imageUrl && (
          <button type="button" disabled={!!busy} onClick={() => void send("remove")} className="mt-5 text-[15px] font-semibold text-link underline-offset-4 hover:underline">
            {busy === "remove" ? "Wird entfernt…" : "Bild entfernen"}
          </button>
        )}
      </div>
    </Sheet>
  );
}

function Option({
  icon,
  title,
  soft,
  onClick,
  busy,
  disabled,
}: {
  icon: string;
  title: string;
  soft: string;
  onClick: () => void;
  busy?: boolean;
  disabled?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="ophoto-opt press">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/icons3d/${icon}.png`} alt="" aria-hidden className="h-9 w-9 shrink-0 object-contain" />
      <span className="min-w-0 flex-1 text-left">
        <span className="block text-[16px] font-extrabold">{title}</span>
        <span className="block truncate text-[14.5px] font-semibold text-soft">{soft}</span>
      </span>
      {busy ? (
        <span className="ophoto-spin" aria-label="Lädt" />
      ) : (
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="opacity-40">
          <path d="m9 6 6 6-6 6" />
        </svg>
      )}
    </button>
  );
}
