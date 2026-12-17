"use client";

/**
 * Alles als PDF (Stefan, 15.12.2026): dieselben Berichte überall dort, wo man
 * sie braucht (Stundenzettel, Löhne, Dokumente). Immer nur das eigene Konto,
 * die Rechte prüft /api/export/pdf bzw. /api/wages/pdf.
 */
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

export type PdfTile = "times" | "plan" | "history" | "pay" | "all";
const TILES: { id: PdfTile; href: () => string; tone: string }[] = [
  { id: "times", href: () => "/api/export/pdf?kind=times", tone: "#3a4a5c" },
  { id: "plan", href: () => "/api/export/pdf?kind=plan", tone: "#4c74a8" },
  { id: "history", href: () => "/api/export/pdf?kind=history", tone: "#4f8a6b" },
  { id: "pay", href: () => "/api/wages/pdf", tone: "#b08a3c" },
  { id: "all", href: () => "/api/export/pdf?kind=all", tone: "#7a64a8" },
];

export async function savePdf(href: string): Promise<boolean> {
  const res = await fetch(href, { cache: "no-store" }).catch(() => null);
  if (!res?.ok || !(res.headers.get("Content-Type") || "").includes("pdf")) return false;
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement("a");
  a.href = url;
  a.download = /filename="([^"]+)"/.exec(res.headers.get("Content-Disposition") || "")?.[1] || "stundello.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  return true;
}

export default function PdfTiles({ only }: { only?: PdfTile[] }) {
  const { t } = useT();
  const [busy, setBusy] = useState<PdfTile | null>(null);
  const [failed, setFailed] = useState<PdfTile | null>(null);
  const list = TILES.filter((x) => !only || only.includes(x.id));
  return (
    <section className="pdf" aria-label={t("pdf.title")}>
      <h3>{t("pdf.title")}</h3>
      <ul>
        {list.map((x) => (
          <li key={x.id}>
            <button
              type="button"
              style={{ ["--tone" as string]: x.tone }}
              disabled={busy !== null}
              onClick={async () => {
                setBusy(x.id);
                setFailed(null);
                if (!(await savePdf(x.href()))) setFailed(x.id);
                setBusy(null);
              }}
            >
              <span className="pdf-sheet" aria-hidden />
              <span role={failed === x.id ? "alert" : undefined}><b>{t(`pdf.${x.id}`)}</b>{busy === x.id ? t("area.loading") : failed === x.id ? t("pdf.failed") : t(`pdf.${x.id}Sub`)}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
