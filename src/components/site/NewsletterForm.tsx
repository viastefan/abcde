"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/lib/i18n/client";

type Lang = "de" | "en" | "pl" | "ru";
const TX: Record<string, Record<Lang, string>> = {
  h: { de: "Neues aus der Reinigung, per E-Mail", en: "News for cleaning companies, by email", pl: "Nowości dla firm sprzątających, e-mailem", ru: "Новости для клининга по почте" },
  ph: { de: "Deine E-Mail", en: "Your email", pl: "Twój e-mail", ru: "Ваша почта" },
  go: { de: "Anmelden", en: "Subscribe", pl: "Zapisz się", ru: "Подписаться" },
  ok: { de: "Fast fertig. Wir haben dir eine Mail geschickt. Bestätige darin deine Anmeldung.", en: "Almost done. We sent you an email. Confirm your subscription there.", pl: "Prawie gotowe. Wysłaliśmy e-mail. Potwierdź w nim zapis.", ru: "Почти готово. Мы отправили письмо. Подтвердите подписку в нём." },
  c1: { de: "Ich möchte den Newsletter per E-Mail. Abmelden geht jederzeit mit einem Klick.", en: "I want the newsletter by email. Unsubscribe any time with one click.", pl: "Chcę newsletter e-mailem. Wypisanie jednym kliknięciem w każdej chwili.", ru: "Хочу получать рассылку. Отписаться можно в любой момент одним кликом." },
  dp: { de: "Datenschutz", en: "Privacy", pl: "Prywatność", ru: "Конфиденциальность" },
  err: { de: "Das hat nicht geklappt. Bitte versuche es noch einmal.", en: "That did not work. Please try again.", pl: "Nie udało się. Spróbuj ponownie.", ru: "Не получилось. Попробуйте ещё раз." },
};

/** Anmeldung zum Newsletter. Double-Opt-In: erst der Klick in der Mail macht die Adresse aktiv. */
export default function NewsletterForm({ source = "footer", className = "" }: { source?: string; className?: string }) {
  const { lang } = useT();
  const t = (k: string) => TX[k]?.[lang as Lang] ?? TX[k]?.de ?? k;
  const [email, setEmail] = useState("");
  const [consent, setConsent] = useState(false);
  const [trap, setTrap] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "done" | string>("idle");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("busy");
    const r = await fetch("/api/newsletter", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, consent, source, website: trap }) }).catch(() => null);
    if (r?.ok) return setState("done");
    const j = r ? await r.json().catch(() => ({})) : {};
    setState(j.error || t("err"));
  }

  if (state === "done") return <p className={`text-[15px] font-semibold text-ink ${className}`} role="status">{t("ok")}</p>;
  return (
    <form onSubmit={submit} className={className} aria-label={t("h")}>
      <p className="text-[17px] font-bold text-ink">{t("h")}</p>
      <div className="mt-3 flex max-w-[460px] flex-wrap gap-2">
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder={t("ph")} aria-label={t("ph")} autoComplete="email" className="min-w-0 flex-1 basis-[200px] rounded-full bg-black/[.05] px-5 py-3 text-[15px] font-medium text-ink outline-none dark:bg-white/10" />
        <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(e) => setTrap(e.target.value)} className="absolute -left-[9999px] h-0 w-0 opacity-0" />
        <button type="submit" disabled={!consent || !email || state === "busy"} className="rounded-full bg-ink px-6 py-3 text-[15px] font-bold text-paper disabled:opacity-40">{t("go")}</button>
      </div>
      <label className="mt-3 flex max-w-[460px] items-start gap-2.5 text-[14px] leading-snug">
        <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-1 h-4 w-4 shrink-0" />
        <span>{t("c1")} <Link href="/datenschutz" className="underline">{t("dp")}</Link></span>
      </label>
      {state !== "idle" && state !== "busy" && <p className="mt-2 text-[14px] font-semibold" role="alert">{state}</p>}
    </form>
  );
}
