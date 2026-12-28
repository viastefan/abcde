"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

/** Einwilligung speichern oder widerrufen. Liefert, ob es geklappt hat. */
export async function saveAiConsent(yes: boolean): Promise<boolean> {
  const res = await fetch("/api/privacy", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "aiConsent", yes }) }).catch(() => null);
  return Boolean(res?.ok);
}

/**
 * Erst fragen, dann schicken (16.12.2026): Bevor Nello eine Frage an das
 * Sprachmodell gibt, sagt die Person einmal ja. Bei „Nicht jetzt" antworten
 * die festen Regeln; der Schalter steht in Einstellungen, Datenschutz.
 */
export default function AiConsent({ onDone }: { onDone: (yes: boolean) => void }) {
  const { t } = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <section className="mt-4 rounded-[26px] bg-fill p-5 text-left">
      <h3 className="text-[18px] tracking-tight">{t("ai.ok.title")}</h3>
      <p className="mt-2 text-[15px] leading-[1.5] text-soft">
        {t("ai.ok.text")}{" "}
        <a href="/datenschutz" target="_blank" rel="noreferrer" className="font-semibold text-link underline underline-offset-4">{t("ai.ok.more")}</a>
      </p>
      {failed && <p role="status" className="mt-2 text-[15px] font-semibold text-danger">{t("sd.failed")}</p>}
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            const ok = await saveAiConsent(true);
            setBusy(false);
            setFailed(!ok);
            if (ok) onDone(true);
          }}
          className="h-12 flex-1 rounded-full bg-primary px-5 text-[16px] font-bold text-white transition active:scale-[0.98] disabled:opacity-50"
        >
          {t("ai.ok.yes")}
        </button>
        <button type="button" disabled={busy} onClick={() => onDone(false)} className="h-12 rounded-full px-5 text-[16px] font-semibold text-soft transition hover:text-ink">
          {t("ai.ok.no")}
        </button>
      </div>
    </section>
  );
}
