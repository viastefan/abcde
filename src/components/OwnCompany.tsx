"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";
import { savePdf } from "./PdfTiles";

/**
 * Vom Mitarbeiter zum Inhaber (16.12.2026), wie OwnCompanySheet in der iPhone-App:
 * Stelle behalten (Vorauswahl) oder ganz wechseln, dann mit PDF und getipptem Wort.
 */
export default function OwnCompany() {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [leave, setLeave] = useState(false);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (!open) return <button type="button" className="sd-sec" onClick={() => setOpen(true)}>{t("own.open")}</button>;
  const field = "w-full rounded-full bg-fill px-5 py-3.5 text-[16px] font-semibold outline-none";
  return (
    <div className="mt-3 flex flex-col gap-3">
      <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t("own.name")} aria-label={t("own.name")} className={field} />
      {[false, true].map((v) => (
        <button key={String(v)} type="button" aria-pressed={leave === v} onClick={() => { setLeave(v); setTyped(""); }} className={`flex items-start gap-3 rounded-[26px] p-5 text-left transition ${leave === v ? "bg-ink text-paper" : "bg-fill text-ink"}`}>
          <span><b className="block text-[17px]">{t(v ? "own.leave" : "own.keep")}</b><span className="text-[15px] leading-snug opacity-75">{t(v ? "own.leaveText" : "own.keepText")}</span></span>
        </button>
      ))}
      {leave && (
        <>
          <button type="button" onClick={() => void savePdf("/api/export/pdf?kind=all").then((ok) => setError(ok ? "" : t("pdf.failed")))} className="h-12 rounded-full bg-fill text-[16px] font-bold">{t("st.allPdf")}</button>
          <label className="text-[15px] font-semibold text-danger">{t("own.type")}<input value={typed} onChange={(e) => setTyped(e.target.value)} autoCapitalize="characters" className={`${field} mt-2 text-ink`} /></label>
        </>
      )}
      {error && <p role="alert" className="text-[15px] font-semibold text-danger">{error}</p>}
      <button
        type="button"
        disabled={busy || !name.trim() || (leave && !typed.trim())}
        onClick={async () => {
          setBusy(true);
          const res = await fetch("/api/company", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "create", name: name.trim(), mode: leave ? "leave" : "keep", confirm: typed }) }).catch(() => null);
          if (res?.ok) return window.location.reload();
          setError((await res?.json().catch(() => null))?.error || t("sd.failed"));
          setBusy(false);
        }}
        className="rounded-full bg-ink py-3.5 text-[17px] font-bold text-paper transition disabled:opacity-40"
      >
        {t("own.go")}
      </button>
    </div>
  );
}
