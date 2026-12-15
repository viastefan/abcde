"use client";

import { useState } from "react";
import { useT } from "@/lib/i18n/client";

const TX: Record<string, { ph: string; send: string; ok: string; err: string }> = {
  de: { ph: "Deine E-Mail für Anfrage oder Admin-Einladung", send: "Absenden", ok: "Danke für deine Eingabe, wir melden uns!", err: "Das hat nicht geklappt. Bitte noch einmal versuchen." },
  en: { ph: "Your email for a request or admin invite", send: "Send", ok: "Thanks for your message, we will get back to you!", err: "That did not work. Please try again." },
  pl: { ph: "Twój e-mail do zapytania lub zaproszenia admina", send: "Wyślij", ok: "Dziękujemy, odezwiemy się!", err: "Nie udało się. Spróbuj ponownie." },
  ru: { ph: "Ваша почта для запроса или приглашения админа", send: "Отправить", ok: "Спасибо, мы свяжемся с вами!", err: "Не получилось. Попробуйте ещё раз." },
};

/** Schlichtes Mailfeld: Kontaktanfrage oder Admin-Einladung. Nach dem Senden schließt es sich und zeigt „Danke" mit Haken. */
export default function MailAnfrage() {
  const { lang } = useT();
  const x = TX[lang as string] || TX.de;
  const [v, setV] = useState("");
  const [st, setSt] = useState<"idle" | "sending" | "done" | "error">("idle");
  const gueltig = /^\S+@\S+\.\S+$/.test(v.trim());

  async function senden(e: React.FormEvent) {
    e.preventDefault();
    if (!gueltig || st === "sending") return;
    setSt("sending");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ topic: "frage", name: "Website-Anfrage", contact: v.trim(), page: window.location.pathname }),
      });
      if (!res.ok) throw new Error();
      setSt("done");
    } catch {
      setSt("error");
    }
  }

  return (
    <div className={`ma${st === "done" ? " is-done" : ""}`}>
      {st === "done" ? (
        <p className="ma-ok" role="status">
          <span className="ma-check" aria-hidden><svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M3.5 8.4l3 3 6-6.4" /></svg></span>
          {x.ok}
        </p>
      ) : (
        <form className="ma-form" onSubmit={senden}>
          <input type="email" inputMode="email" autoComplete="email" className="ma-in" placeholder={x.ph} value={v} onChange={(e) => { setV(e.target.value); if (st === "error") setSt("idle"); }} aria-label={x.ph} />
          <button type="submit" className={`ma-go${v ? " is-on" : ""}`} disabled={!gueltig || st === "sending"} aria-label={x.send}>
            <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 9h10M9.5 4.5L14 9l-4.5 4.5" /></svg>
          </button>
          {st === "error" && <span className="ma-err" role="alert">{x.err}</span>}
        </form>
      )}
    </div>
  );
}
