"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { captureSource } from "@/lib/source";
import NelloEcke from "@/components/site/NelloEcke";
import { useT } from "@/lib/i18n/client";

/**
 * Chat auf der öffentlichen Website (Stefan, 11.12.2026 — Vorbild:
 * der forma-si-Chat). Pille unten rechts mit den zwei Gesichtern von
 * Stefan und Ramon (dieselben Avatar-Bilder wie auf forma-si.de),
 * Panel als schwebende Karte. Geführter Ablauf statt Fake-KI:
 * Anliegen wählen → Name → Kontakt (Mail oder Telefon) → ehrliche
 * Bestätigung „Wir melden uns bei dir." Der Lead geht an /api/leads
 * und wird dort mit dem Quellen-Vermerk „website-chat" gespeichert
 * (lib/leads.ts). Nur auf den Website-Seiten eingebunden (über die
 * SiteChrome-Seiten), nicht in der App.
 *
 * Marke (Stefan, 11.12.2026): Der Produktname bleibt „Stundello"
 * (der Zwischenname „Cleum" wurde gehalten) — alle Texte dieses
 * Chats laufen auf „Stundello". Die Gesichter in der Pille bleiben
 * wie beauftragt Stefan und Ramon.
 *
 * Einstieg (Stefan, 11.12.2026, 05:25 Uhr): KEINE Begrüßung mehr —
 * das Panel eröffnet mit einer Aussage im Stil des zweiten
 * Abschnitts von forma-si.de: Hauptaussage groß und selbstbewusst,
 * darunter eine ruhige zweite Zeile in Grau. Kein „Hallo".
 */

const TOPICS = [
  { id: "app-testen" },
  { id: "frage" },
  { id: "team-firma" },
  { id: "erstgespraech" },
  { id: "wechsel-check" },
  { id: "support" },
] as const;

type TopicId = (typeof TOPICS)[number]["id"];
const braucht = (id: TopicId) => id === "frage" || id === "support";
type Step = "topic" | "note" | "name" | "contact" | "sending" | "done";
type Bubble = { id: number; from: "bot" | "user"; text: string };

/** Dieselben Bilder + Ausschnitte wie die forma-si-Chat-Pille. */
const FACES = [
  { name: "Stefan", src: "/images/stefan-480w.webp", pos: "50% 25%" },
  { name: "Ramon", src: "/images/team-hardware-480w.webp", pos: "50% 30%" },
] as const;

function Faces({ sizeClass }: { sizeClass: string }) {
  return (
    <span className="flex shrink-0 -space-x-2.5" aria-hidden>
      {FACES.map((f) => (
        <span key={f.name} className="relative shrink-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={f.src}
            alt=""
            width={96}
            height={96}
            className={`${sizeClass} aspect-square shrink-0 rounded-full object-cover ring-2 ring-paper`}
            style={{ objectPosition: f.pos }}
          />
          {/* Online-Punkt (Stefan, 14:51 Uhr): dezentes „wir sind da" */}
          <span className="absolute bottom-0 right-0 size-[9px] rounded-full bg-live ring-2 ring-paper" />
        </span>
      ))}
    </span>
  );
}

function LineIcon({
  size = 20,
  children,
}: {
  size?: number;
  children: React.ReactNode;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {children}
    </svg>
  );
}

const IconChat = () => (
  <LineIcon size={17}>
    <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.3 0-2.6-.3-3.7-.8L3 20l.9-5.3A8.5 8.5 0 1 1 21 11.5Z" />
  </LineIcon>
);
const IconX = () => (
  <LineIcon size={18}>
    <path d="M5 5l14 14M19 5L5 19" />
  </LineIcon>
);
const IconSend = () => (
  <LineIcon size={19}>
    <path d="M12 19V5M5 12l7-7 7 7" />
  </LineIcon>
);
const IconCheck = () => (
  <LineIcon size={26}>
    <path d="M4.5 12.5l5 5 10-11" />
  </LineIcon>
);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/** Grobe Vorprüfung im Browser — der Server prüft verbindlich. */
function contactLooksValid(value: string): boolean {
  const v = value.trim();
  if (EMAIL_RE.test(v)) return true;
  return v.replace(/\D/g, "").length >= 6;
}

export default function SiteChat({ neu = false }: { /** Nello aus Seide (Probe auf /neu). */ neu?: boolean }) {
  const [open, setOpen] = useState(false);
  const [teaser, setTeaser] = useState(false);
  const { t: tr, lang } = useT();
  const topicLabel = (id: string) => tr(`site.chat.topic.${id}`);

  // Teaser-Blase (Stefan, 14:51 Uhr): nach 5 Sekunden einmal je
  // Sitzung über der Pille — wegklickbar, Klick öffnet den Chat.
  useEffect(() => {
    if (open) {
      setTeaser(false);
      return;
    }
    let seen = false;
    try {
      seen = sessionStorage.getItem("schifta-chat-teaser") === "1";
    } catch {
      seen = false;
    }
    if (seen) return;
    const t = window.setTimeout(() => setTeaser(true), 5000);
    return () => window.clearTimeout(t);
  }, [open ]);

  const dismissTeaser = () => {
    setTeaser(false);
    try {
      sessionStorage.setItem("schifta-chat-teaser", "1");
    } catch {
      /* private mode */
    }
  };
  const [step, setStep] = useState<Step>("topic");
  const [topic, setTopic] = useState<TopicId | null>(null);
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [draft, setDraft] = useState("");
  const [hint, setHint] = useState("");
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const bubbleId = useRef(0);

  /**
   * Neue Blasen anhängen. Die Objekte entstehen AUSSERHALB des
   * State-Updaters (der Updater bleibt rein) — sonst erzeugt die
   * doppelte Updater-Auswertung im Dev-StrictMode doppelte Keys.
   */
  const addBubbles = (...fresh: Array<{ from: Bubble["from"]; text: string }>) => {
    const items = fresh.map((f) => ({ id: ++bubbleId.current, from: f.from, text: f.text }));
    setBubbles((prev) => [...prev, ...items]);
  };

  // Verlauf immer ans Ende scrollen, wenn etwas dazukommt.
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [bubbles, step, open]);

  // Eingabefeld fokussieren, wenn ein Eingabe-Schritt aktiv wird (nur
  // Desktop — am Handy würde sonst sofort die Tastatur aufspringen).
  useEffect(() => {
    if (open && (step === "note" || step === "name" || step === "contact") && window.matchMedia("(min-width: 640px)").matches) {
      inputRef.current?.focus();
    }
  }, [open, step]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open ]);

  // Externe Öffnung: Die Service-Sektion feuert „schifta:open-chat"
  // (Knopf „Im Chat fragen") — der Chat lauscht hier darauf.
  useEffect(() => {
    // Mit detail.topic öffnet der Chat direkt im Anliegen (z. B. der
    // Hero-Knopf „Erstgespräch buchen").
    const onOpenChat = (e: Event) => {
      setOpen(true);
      const id = (e as CustomEvent<{ topic?: string }>).detail?.topic;
      const t = TOPICS.find((x) => x.id === id);
      if (t) window.setTimeout(() => chooseTopicRef.current?.(t), 60);
    };
    window.addEventListener("schifta:open-chat", onOpenChat);
    return () => window.removeEventListener("schifta:open-chat", onOpenChat);
  }, []);

  const chooseTopicRef = useRef<((t: (typeof TOPICS)[number]) => void) | null>(null);
  const chooseTopic = (t: (typeof TOPICS)[number]) => {
    setTopic(t.id);
    addBubbles(
      { from: "user", text: topicLabel(t.id) },
      // Bei einer Frage oder einem Problem zuerst die Frage selbst, sonst wissen wir nicht, worum es geht.
      { from: "bot", text: tr(braucht(t.id) ? "site.chat.askNote" : "site.chat.askName") },
    );
    setStep(braucht(t.id) ? "note" : "name");
    setHint("");
    setDraft("");
  };

  chooseTopicRef.current = chooseTopic;

  const submitNote = () => {
    const clean = draft.trim();
    if (!clean) return;
    setNote(clean);
    addBubbles({ from: "user", text: clean }, { from: "bot", text: tr("site.chat.askName2") });
    setStep("name");
    setDraft("");
  };

  const submitName = () => {
    const clean = draft.trim();
    if (!clean) {
      setHint(tr("site.chat.needName"));
      return;
    }
    setName(clean);
    addBubbles(
      { from: "user", text: clean },
      {
        from: "bot",
        text: tr("site.chat.askContact", { name: clean.split(" ")[0] }),
      },
    );
    setStep("contact");
    setHint("");
    setDraft("");
  };

  const submitContact = async () => {
    const value = draft.trim();
    if (!contactLooksValid(value)) {
      setHint(tr("site.chat.badContact"));
      return;
    }
    setHint("");
    addBubbles({ from: "user", text: value });
    setStep("sending");
    try {
      const res = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          name,
          contact: value,
          page: window.location.pathname,
          source: captureSource(),
          lang,
          ...(note ? { booking: { note } } : {}),
        }),
      });
      if (!res.ok) throw new Error("lead failed");
      // Keine Extra-Blase: Die Bestätigung steht einmal im
      // Abschluss-Block darunter („Wir melden uns bei dir.").
      setStep("done");
      setDraft("");
    } catch {
      addBubbles({
        from: "bot",
        text: tr("site.chat.failed"),
      });
      setStep("contact");
    }
  };

  const feld = tr(step === "note" ? "site.chat.note" : step === "name" ? "site.chat.name" : "site.chat.contact");

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step === "note") submitNote();
    else if (step === "name") submitName();
    else if (step === "contact") void submitContact();
  };

  return (
    <>
      {!open && <NelloEcke neu={neu} onClick={() => setOpen(true)} />}

      {!open && teaser && (
        <div className="teaser-in fixed bottom-[4.75rem] right-4 z-[60] w-[min(17.5rem,calc(100vw-2rem))] sm:bottom-[5.75rem] sm:right-6">
          <button
            type="button"
            onClick={() => {
              dismissTeaser();
              setOpen(true);
            }}
            className="block w-full rounded-[1.25rem] bg-white p-4 pr-10 text-left shadow-pop ring-1 ring-black/10 transition hover:-translate-y-0.5 dark:bg-[#0d0e0f] dark:ring-white/15"
          >
            <span className="block text-[13.5px] font-medium leading-snug tracking-tight text-[#0e0f10] dark:text-[#fbfaf9]">
              {tr("site.chat.teaser")}
            </span>
          </button>
          <button
            type="button"
            onClick={dismissTeaser}
            aria-label={tr("site.chat.teaserClose")}
            className="absolute right-2.5 top-2.5 grid size-7 place-items-center rounded-full bg-fill text-soft transition hover:text-ink"
          >
            <IconX />
          </button>
        </div>
      )}

      {!open && (
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-expanded={false}
          aria-label={tr("site.chat.open")}
          className="site-chat__pill fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-full bg-white/90 p-1 pr-3 shadow-pop ring-1 ring-black/10 backdrop-blur-md transition-transform duration-300 hover:-translate-y-0.5 active:scale-[0.97] dark:bg-[#0d0e0f]/92 dark:ring-white/15 sm:bottom-6 sm:right-6"
        >
          <Faces sizeClass="size-7" />
          <span className="flex items-center gap-1.5 text-[13px] font-semibold tracking-tight text-[#0e0f10] dark:text-[#fbfaf9]">
            <span className="text-soft">
              <IconChat />
            </span>
            {tr("site.chat.pill")}
          </span>
        </button>
      )}

      {open && (
        <>
          <button
            type="button"
            aria-label={tr("site.chat.close")}
            onClick={() => setOpen(false)}
            className="site-chat__backdrop fixed inset-0 z-[60] bg-inkfix/30 backdrop-blur-[2px] sm:hidden"
          />
          <div
            role="dialog"
            aria-label={tr("site.chat.dialog")}
            className="site-chat__panel fixed inset-x-3 bottom-3 z-[70] flex h-[min(600px,calc(100dvh-5rem))] flex-col overflow-hidden rounded-[1.75rem] bg-paper shadow-pop ring-1 ring-line sm:inset-x-auto sm:bottom-6 sm:right-6 sm:h-[min(620px,calc(100dvh-7rem))] sm:w-[24.5rem]"
          >
            {/* Kopf */}
            <div className="flex shrink-0 items-center gap-3 px-4 py-3.5">
              <Faces sizeClass="size-9" />
              <div className="min-w-0 flex-1 leading-tight">
                <p className="text-[15px] font-semibold tracking-tight text-ink">Stefan &amp; Ramon</p>
                <p className="mt-0.5 flex items-center gap-1.5 text-[12.5px] font-medium text-soft">
                  <span className="size-[7px] rounded-full bg-live" aria-hidden />
                  {tr("site.chat.online")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label={tr("site.chat.close")}
                className="grid size-9 shrink-0 place-items-center rounded-full bg-fill text-soft transition hover:text-ink"
              >
                <IconX />
              </button>
            </div>

            {/* Verlauf */}
            <div ref={scrollRef} className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-4 py-4">
              {/* Einstieg als Aussage statt Begrüßung (Stefan,
                  11.12.2026): Statement-Typo wie auf forma-si.de —
                  Hauptaussage groß, zweite Zeile ruhig in Grau. */}
              <div className="pb-1 pt-1">
                <p className="text-[21px] font-bold leading-[1.16] tracking-tight text-ink">
                  {tr("site.chat.intro1")}
                </p>
                <p className="mt-2 text-[14px] leading-[1.5] text-soft">
                  {tr("site.chat.intro2")}
                </p>
              </div>
              {bubbles.map((b) =>
                b.from === "bot" ? (
                  <p
                    key={b.id}
                    className="site-chat__msg max-w-[85%] rounded-2xl rounded-tl-md bg-fill px-3.5 py-2.5 text-[14.5px] leading-[1.5] text-ink"
                  >
                    {b.text}
                  </p>
                ) : (
                  <p
                    key={b.id}
                    className="site-chat__msg ml-auto max-w-[85%] rounded-full rounded-br-md bg-ink px-3.5 py-2.5 text-[14.5px] leading-[1.5] text-paper"
                  >
                    {b.text}
                  </p>
                ),
              )}
              {step === "done" && (
                <div className="site-chat__msg flex items-center gap-3 pt-1">
                  <span className="sc-haken grid size-9 shrink-0 place-items-center">
                    <IconCheck />
                  </span>
                  <p className="text-[14.5px] font-medium leading-[1.45] text-ink">
                    {tr("site.chat.done")}
                  </p>
                </div>
              )}
            </div>

            {/* Eingabe-Bereich je Schritt */}
            <div className="shrink-0 px-3.5 py-3">
              {step === "topic" && (
                <div className="flex flex-col gap-2">
                  {TOPICS.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => chooseTopic(t)}
                      className="sc-thema rounded-2xl bg-fill px-4 py-3 text-left text-[15px] font-medium text-ink transition"
                    >
                      {topicLabel(t.id)}
                    </button>
                  ))}
                </div>
              )}

              {(step === "note" || step === "name" || step === "contact" || step === "sending") && (
                <form onSubmit={onSubmit} noValidate>
                  <div className="flex items-center gap-2">
                    <input
                      ref={inputRef}
                      value={draft}
                      onChange={(e) => setDraft(e.target.value)}
                      disabled={step === "sending"}
                      type="text"
                      maxLength={step === "note" ? 1200 : 254}
                      inputMode={step === "contact" ? "email" : undefined}
                      autoComplete={step === "note" ? "off" : step === "name" ? "name" : "email"}
                      placeholder={feld}
                      aria-label={feld}
                      className="min-w-0 flex-1 rounded-full bg-fill px-4 py-3 text-[15px] text-ink outline-none ring-primary placeholder:text-faint focus:ring-2 disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={step === "sending" || !draft.trim()}
                      aria-label={tr("site.chat.send")}
                      className="grid size-11 shrink-0 place-items-center rounded-full bg-primary text-white transition hover:bg-primary/85 disabled:opacity-40"
                    >
                      <IconSend />
                    </button>
                  </div>
                  {hint && <p className="px-2 pt-2 text-[12.5px] font-medium text-danger">{hint}</p>}
                  {step === "sending" && (
                    <p className="px-2 pt-2 text-[12.5px] text-soft">{tr("site.chat.sending")}</p>
                  )}
                </form>
              )}

              {step === "done" && (
                <div className="flex flex-col gap-2">
                  {topic === "app-testen" && (
                    <Link prefetch={false}
                      href="/register"
                      className="rounded-full bg-ink py-3 text-center text-[15px] font-semibold text-paper transition hover:opacity-90"
                    >
                      {tr("site.chat.startFree")}
                    </Link>
                  )}
                  <button
                    type="button"
                    onClick={() => setOpen(false)}
                    className="rounded-full bg-fill py-3 text-[15px] font-semibold text-ink transition hover:bg-line"
                  >
                    {tr("site.chat.finish")}
                  </button>
                </div>
              )}

              <p className="pt-2.5 text-center text-[11.5px] text-faint">
                {tr("site.chat.privacy")}
              </p>
            </div>
          </div>
        </>
      )}
    </>
  );
}
