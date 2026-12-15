"use client";

import { useT } from "@/lib/i18n/client";
import { useCallback, useEffect, useState } from "react";
import DotsIcon from "./DotsIcon";
import { getThemeMode, setThemeMode, type ThemeMode } from "@/lib/theme";

/**
 * Onboarding (Stefan, 11.12.2026): Beim ersten Betreten der App
 * eine Einführung aus Karten — per „Weiter" durchblättern,
 * überspringbar, je Rolle passend, nur EINMAL automatisch
 * (Status pro Konto im Browser gespeichert), später aus den
 * Einstellungen erneut aufrufbar (Event „schifta:open-onboarding").
 * Wenig Text, positive Sprache, keine Punkte-Menüs.
 */
type Step = { title: string; text: string; icon: string };

export default function Onboarding({
  isAdmin,
  userEmail,
}: {
  isAdmin: boolean;
  userEmail: string;
}) {
  const { t } = useT();
  const key = `schifta-onboarding-${userEmail.toLowerCase()}`;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState(0);
  // Erst die Frage nach Hell oder Dunkel (13.12.2026), dann die Karten.
  const [askTheme, setAskTheme] = useState(true);
  const [mode, setMode] = useState<ThemeMode>("system");

  useEffect(() => {
    try {
      if (!localStorage.getItem(key)) {
        setMode(getThemeMode());
        setAskTheme(true);
        setOpen(true);
      }
    } catch {
      /* Speicher nicht verfügbar — Einführung einfach nicht zeigen. */
    }
    const onOpen = () => {
      setStep(0);
      setAskTheme(false);
      setOpen(true);
    };
    window.addEventListener("schifta:open-onboarding", onOpen);
    return () => window.removeEventListener("schifta:open-onboarding", onOpen);
  }, [key]);

  const close = useCallback(() => {
    setOpen(false);
    try {
      localStorage.setItem(key, new Date().toISOString());
    } catch {
      /* egal — dann erscheint sie ggf. erneut */
    }
    // Reihenfolge der Erst-Einstiege: erst diese Einführung, DANACH
    // darf das Konnektor-Sheet kommen (nie beides übereinander).
    window.dispatchEvent(new Event("schifta:onboarding-done"));
  }, [key]);

  if (!open) return null;

  const steps: Step[] = isAdmin
    ? [
        {
          title: t("ob.admin1.title"),
          text: t("ob.admin1.text"),
          icon: "/icons3d/home.png",
        },
        {
          title: t("ob.admin2.title"),
          text: t("ob.admin2.text"),
          icon: "/icons3d/aufgaben.png",
        },
        {
          title: t("ob.admin3.title"),
          text: t("ob.admin3.text"),
          icon: "/icons3d/uhr.png",
        },
        {
          title: t("ob.admin4.title"),
          text: t("ob.admin4.text"),
          icon: "/icons3d/pokal.png",
        },
        {
          title: t("ob.admin5.title"),
          text: t("ob.admin5.text"),
          icon: "/icons3d/chat.png",
        },
      ]
    : [
        {
          title: t("ob.worker1.title"),
          text: t("ob.worker1.text"),
          icon: "/icons3d/home.png",
        },
        {
          title: t("ob.worker2.title"),
          text: t("ob.worker2.text"),
          icon: "/icons3d/aufgaben.png",
        },
        {
          title: t("ob.worker3.title"),
          text: t("ob.worker3.text"),
          icon: "/icons3d/uhr.png",
        },
        {
          title: t("ob.worker4.title"),
          text: t("ob.worker4.text"),
          icon: "/icons3d/pokal.png",
        },
        {
          title: t("ob.worker5.title"),
          text: t("ob.worker5.text"),
          icon: "/icons3d/chat.png",
        },
      ];

  const pick = (m: ThemeMode) => {
    setMode(m);
    setThemeMode(m);
  };

  if (askTheme) {
    const opts: { m: ThemeMode; label: string }[] = [
      { m: "hell", label: t("settings.themeLight") },
      { m: "dunkel", label: t("settings.themeDark") },
    ];
    return (
      <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={t("ob.pickTheme")}>
        <div className="pop-in w-full max-w-sm rounded-[28px] bg-white p-7 shadow-pop">
          <h2 className="text-center text-[24px] font-bold leading-[1.08]">{t("ob.lightOrDark")}</h2>
          <p className="mt-2.5 text-center text-[15px] leading-[1.5] text-soft">{t("ob.themeHint")}</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            {opts.map((o) => (
              <button key={o.m} type="button" onClick={() => pick(o.m)} className={`thm-opt ${mode === o.m ? "is-on" : ""}`} aria-pressed={mode === o.m}>
                <span className={`thm-prev is-${o.m}`} aria-hidden>
                  <span className="thm-bar" />
                  <span className="thm-card"><i /><i /></span>
                  <span className="thm-card is-sm"><i /></span>
                </span>
                <span className="thm-label">{o.label}</span>
              </button>
            ))}
          </div>
          <button type="button" onClick={() => pick("system")} className={`thm-sys ${mode === "system" ? "is-on" : ""}`}>
            {t("ob.likeDevice")}
          </button>
          <button
            type="button"
            onClick={() => setAskTheme(false)}
            className="mt-5 w-full rounded-full bg-ink py-3 text-[15.5px] font-semibold text-paper transition hover:opacity-90 active:scale-[0.99]"
          >
            {t("ob.next")}
          </button>
        </div>
      </div>
    );
  }

  const current = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/45 p-4 sm:items-center" role="dialog" aria-modal="true" aria-label={t("ob.intro")}>
      <div className="pop-in w-full max-w-sm rounded-[28px] bg-white p-7 shadow-pop">
        {/* Nur das Zeichen aus Punkten (Stefan, 15.12.2026); auf der ersten
            Karte schreiben die Punkte einmal „Hallo" und werden dann zum Haus. */}
        <div className="grid h-[132px] place-items-center" key={step}>
          <DotsIcon src={current.icon} size={124} grid={36} intro={step === 0 ? t("ob.sp.Hallo") : undefined} />
        </div>
        <h2 className="mt-4 text-center text-[24px] font-bold leading-[1.08] tracking-tight">{current.title}</h2>
        <p className="mt-2.5 text-center text-[15px] leading-[1.5] text-soft">{current.text}</p>
        <div className="mt-6 flex items-center justify-center gap-1.5" aria-hidden>
          {steps.map((_, i) => (
            <span
              key={i}
              className={`h-2 rounded-full transition-all ${i === step ? "w-6 bg-ink" : "w-2 bg-ink/15"}`}
            />
          ))}
        </div>
        <button
          type="button"
          onClick={() => (last ? close() : setStep((s) => s + 1))}
          className="mt-6 w-full rounded-full bg-ink py-3 text-[15.5px] font-semibold text-paper transition hover:opacity-90 active:scale-[0.99]"
        >
          {step === 0 ? t("ob.letsStart") : last ? t("ob.go") : t("ob.next")}
        </button>
        {!last && (
          <button
            type="button"
            onClick={close}
            className="mt-2 w-full rounded-full py-2.5 text-[14px] font-semibold text-soft transition hover:text-ink"
          >
            {t("ob.skip")}
          </button>
        )}
      </div>
    </div>
  );
}
