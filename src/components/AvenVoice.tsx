"use client";

/**
 * Mit Nello sprechen (Stefan, 15.12.2026): freihändiges Gespräch in Plus und
 * Ultra. Zuhören, verstehen, antworten, weiter zuhören. Was Nello ändern will,
 * liest sie vor; erst ein klares „Ja" (oder der Tipp auf Ausführen) macht es.
 * Erkennung und Stimme kommen vom Gerät, es wird keine Aufnahme gespeichert.
 * Öffnen überall per `window.dispatchEvent(new Event("schifta:voice"))`.
 * Gleicher Ablauf wie `AvenVoice.swift` in der iOS-App.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useT } from "@/lib/i18n/client";
import Iris from "./Iris";

export const VOICE_EVENT = "schifta:voice";

type Rec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
};
type Phase = "listen" | "think" | "speak" | "pause" | "locked" | "error";
type Step = { label: string; warnings: string[] };

const YES = /^(ja|jo|jep|jawohl|okay|ok|passt|genau|gerne|mach das|mach es|ausführen|bestätigen|yes|yeah|sure|do it|tak|dobrze|да|хорошо)\b/i;
const NO = /^(nein|nee|nö|stopp?|abbrechen|lass das|doch nicht|no|cancel|nie|нет|отмена)\b/i;

function recCtor(): (new () => Rec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}
export const voiceSupported = () => Boolean(recCtor()) && typeof window !== "undefined" && "speechSynthesis" in window;

/** Für die Stimme: Zeichen weg, die niemand vorliest. */
const speakable = (s: string) => s.replace(/[*_#`]/g, "").replace(/(\d{1,2}:\d{2})\s*[–-]\s*(\d{1,2}:\d{2})/g, "$1 bis $2").replace(/^\s*[•-]\s*/gm, "").replace(/\n+/g, ". ");

/** Die natürlichste Stimme, die das Gerät für die Sprache hat. */
function bestVoice(locale: string): SpeechSynthesisVoice | undefined {
  const base = locale.slice(0, 2);
  const score = (v: SpeechSynthesisVoice) => (/premium|enhanced|natural|neural|siri/i.test(v.name) ? 4 : 0) + (/google|anna|helena/i.test(v.name) ? 2 : 0) + (v.lang.replace("_", "-") === locale ? 1 : 0);
  return window.speechSynthesis.getVoices().filter((v) => v.lang.slice(0, 2) === base).sort((a, b) => score(b) - score(a))[0];
}

export default function AvenVoice() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const on = () => setOpen(true);
    window.addEventListener(VOICE_EVENT, on);
    return () => window.removeEventListener(VOICE_EVENT, on);
  }, []);
  return open ? <Talk onClose={() => setOpen(false)} /> : null;
}

function Talk({ onClose }: { onClose: () => void }) {
  const { t, locale } = useT();
  const tRef = useRef(t);
  tRef.current = t;
  const [phase, setPhaseState] = useState<Phase>("think");
  const [heard, setHeard] = useState("");
  const [said, setSaid] = useState("");
  const [pending, setPending] = useState<{ id: string; steps: Step[] } | null>(null);
  const [level, setLevel] = useState(0);
  const phaseRef = useRef<Phase>("think");
  const pendingRef = useRef<{ id: string; steps: Step[] } | null>(null);
  const rec = useRef<Rec | null>(null);
  const log = useRef<{ role: "user" | "assistant"; text: string }[]>([]);
  const alive = useRef(true);
  const quiet = useRef(0);
  const empty = useRef(0);
  const fast = useRef(0);
  const turn = useRef(0);

  const go = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const keep = (p: { id: string; steps: Step[] } | null) => {
    pendingRef.current = p;
    setPending(p);
  };
  /**
   * Nellos Stimme über ElevenLabs (/api/aven/speak), wenn sie eingerichtet ist; sonst die Stimme des Geräts.
   * `seq` zählt jede Ansage: eine verspätete Antwort für eine alte Ansage wird nicht mehr abgespielt.
   */
  const cloud = useRef(false);
  const seq = useRef(0);
  const player = useRef<HTMLAudioElement | null>(null);
  const pulse = useRef<number | undefined>(undefined);
  const stopCloud = useCallback(() => {
    seq.current += 1;
    window.clearInterval(pulse.current);
    const a = player.current;
    player.current = null;
    if (a) {
      a.onended = a.onerror = null;
      a.pause();
      if (a.src.startsWith("blob:")) URL.revokeObjectURL(a.src);
    }
  }, []);
  useEffect(() => {
    fetch("/api/aven/speak", { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((d) => { cloud.current = Boolean(d?.on); }).catch(() => undefined);
  }, []);

  const hush = useCallback(() => {
    window.clearTimeout(quiet.current);
    const r = rec.current;
    rec.current = null;
    if (r) {
      r.onresult = r.onend = r.onerror = null;
      try { r.abort(); } catch { /* schon beendet */ }
    }
    window.speechSynthesis?.cancel();
    stopCloud();
  }, [stopCloud]);

  const listen = useCallback(() => {
    if (!alive.current) return;
    hush();
    const Ctor = recCtor();
    if (!Ctor) return go("error");
    const r = new Ctor();
    rec.current = r;
    r.lang = locale;
    r.interimResults = true;
    r.continuous = true;
    let text = "";
    const done = () => {
      if (rec.current !== r) return;
      hush();
      // Endet das Zuhören sofort ohne Text, mehrfach hintereinander: Erkennung steht nicht zur Verfügung.
      if (!text.trim() && Date.now() - t0 < 900 && ++fast.current >= 2) {
        fast.current = 0;
        setSaid(tRef.current("vo.noRec"));
        return go("error");
      }
      if (text.trim()) {
        empty.current = 0;
        void answer(text.trim());
      } else if (++empty.current < 3) listen();
      else go("pause");
    };
    r.onresult = (e) => {
      text = Array.from({ length: e.results.length }, (_, i) => e.results[i][0]?.transcript || "").join(" ").replace(/\s+/g, " ");
      setHeard(text.trim());
      setLevel(0.55 + Math.random() * 0.45);
      // Eine kurze Sprechpause heißt: fertig gesagt.
      window.clearTimeout(quiet.current);
      quiet.current = window.setTimeout(done, 1250);
    };
    const t0 = Date.now();
    r.onerror = (e) => {
      if (rec.current !== r) return;
      // Erkennung ohne Dienst (z. B. Browser-Fenster ohne Google-Spracherkennung): nicht endlos neu starten.
      if (e.error === "network" || e.error === "language-not-supported" || e.error === "bad-grammar") {
        hush();
        setSaid(tRef.current("vo.noRec"));
        go("error");
        return;
      }
      if (e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture") {
        hush();
        setSaid(tRef.current("vo.micBlocked"));
        go("error");
      }
    };
    r.onend = done;
    setHeard("");
    go("listen");
    try { r.start(); } catch { go("pause"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [go, hush, locale]);

  const speak = useCallback((text: string) => {
    if (!alive.current) return;
    setSaid(text);
    go("speak");
    log.current.push({ role: "assistant", text });
    let over = false;
    let safety = 0;
    const next = () => {
      if (over) return;
      over = true;
      window.clearTimeout(safety);
      window.clearInterval(pulse.current);
      if (phaseRef.current === "speak") listen();
    };
    // Stimme des Geräts: der bisherige Weg und der Rückfall, wenn ElevenLabs nicht antwortet.
    const local = () => {
      if (over) return;
      const u = new SpeechSynthesisUtterance(speakable(text));
      u.lang = locale;
      const v = bestVoice(locale);
      if (v) u.voice = v;
      u.rate = 1.04;
      u.onboundary = () => setLevel(0.5 + Math.random() * 0.5);
      u.onend = next;
      u.onerror = next;
      // Manche Browser melden das Ende nie: nach geschätzter Dauer trotzdem weiter.
      window.clearTimeout(safety);
      safety = window.setTimeout(next, 4000 + text.length * 95);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    };
    window.speechSynthesis.cancel();
    stopCloud();
    if (!cloud.current) return local();
    const mine = seq.current;
    safety = window.setTimeout(next, 12_000 + text.length * 120);
    fetch("/api/aven/speak", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: speakable(text) }) })
      .then(async (res) => {
        if (res.status === 503) cloud.current = false;
        if (!res.ok) throw new Error(String(res.status));
        const blob = await res.blob();
        if (mine !== seq.current || !alive.current || phaseRef.current !== "speak") return;
        const a = new Audio(URL.createObjectURL(blob));
        player.current = a;
        a.onended = () => { if (mine === seq.current) { stopCloud(); next(); } };
        a.onerror = () => { if (mine === seq.current) { stopCloud(); local(); } };
        pulse.current = window.setInterval(() => setLevel(0.5 + Math.random() * 0.5), 140);
        await a.play();
      })
      .catch(() => {
        // Nicht eingerichtet, zu viele Aufrufe, Netz weg oder der Browser lässt den Ton nicht starten: Gerätestimme.
        if (mine !== seq.current) return;
        stopCloud();
        local();
      });
  }, [go, listen, locale, stopCloud]);

  const post = async (body: Record<string, unknown>) => {
    const res = await fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).catch(() => null);
    return { ok: Boolean(res?.ok), status: res?.status || 0, d: res ? await res.json().catch(() => null) : null };
  };

  async function settle(yes: boolean) {
    const p = pendingRef.current;
    if (!p) return;
    hush();
    keep(null);
    go("think");
    const mine = ++turn.current;
    const r = await post(yes ? { confirm: true, pendingId: p.id } : { cancel: true, pendingId: p.id });
    if (mine !== turn.current) return;
    if (yes) window.dispatchEvent(new Event("schifta:shifts-changed"));
    speak(yes ? r.d?.reply || r.d?.error || t("sd.failed") : t("vo.nothing"));
  }

  async function answer(text: string) {
    setHeard(text);
    if (pendingRef.current) {
      if (YES.test(text)) return settle(true);
      if (NO.test(text)) return settle(false);
      const old = pendingRef.current;
      keep(null);
      void post({ cancel: true, pendingId: old.id });
    }
    go("think");
    const mine = ++turn.current;
    const history = log.current.slice(-12);
    log.current.push({ role: "user", text });
    const r = await post({ text, history, voice: true });
    if (!alive.current || mine !== turn.current) return;
    if (r.status === 402) {
      setSaid("");
      return go("locked");
    }
    if (typeof r.d?.pendingId === "string" && Array.isArray(r.d.pending) && r.d.pending.length) {
      keep({ id: r.d.pendingId, steps: r.d.pending });
      const ask = r.d.pending.map((s: Step) => [s.label.replace(/^[^:]+: /, ""), ...s.warnings].join(". ")).join(". ");
      return speak(`${String(r.d.reply || "").replace(/:\s*$/, ".")} ${ask}. ${t("vo.askOk")}`.trim());
    }
    speak(r.d?.reply || r.d?.error || t("sd.failed"));
  }

  useEffect(() => {
    alive.current = true;
    document.body.style.overflow = "hidden";
    window.speechSynthesis?.getVoices();
    void fetch("/api/ai/ask", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!alive.current) return;
        if (d?.plan?.tarif === "free") go("locked");
        else if (!recCtor()) {
          setSaid(tRef.current("vo.noBrowser"));
          go("error");
        } else listen();
      })
      .catch(() => go("error"));
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const fade = window.setInterval(() => setLevel((l) => l * 0.72), 110);
    document.addEventListener("keydown", key);
    return () => {
      alive.current = false;
      turn.current++;
      hush();
      document.body.style.overflow = "";
      document.removeEventListener("keydown", key);
      window.clearInterval(fade);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const tap = () => {
    if (phase === "listen") {
      hush();
      go("pause");
    } else if (phase === "speak" || phase === "pause") listen();
  };
  const line = phase === "listen" ? heard : phase === "think" ? heard : said;

  return (
    <div className="vo" role="dialog" aria-modal="true" aria-label={t("vo.title")}>
      <button type="button" className="vo-x" onClick={onClose} aria-label={t("common.close")}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
      <button type="button" className={`vo-iris is-${phase}`} onClick={tap} aria-label={phase === "listen" ? t("vo.pause") : t("vo.talk")} disabled={phase === "locked" || phase === "error" || phase === "think"}>
        <Iris size={240} tone="farben" level={phase === "listen" || phase === "speak" ? level : 0} state={phase === "listen" ? "listening" : phase === "think" ? "reasoning" : phase === "speak" ? "speaking" : "idle"} />
      </button>
      {phase === "locked" ? (
        <div className="vo-text">
          <h2>{t("vo.lockTitle")}</h2>
          <p>{t("vo.lockText")}</p>
          <button type="button" className="vo-main" onClick={() => { onClose(); window.dispatchEvent(new CustomEvent("schifta:open-settings", { detail: "tarif" })); }}>{t("vo.lockGo")}</button>
        </div>
      ) : (
        <div className="vo-text" aria-live="polite">
          <p className="vo-state">{t(`vo.${phase}`)}</p>
          <h2 className={phase === "listen" || phase === "think" ? "is-me" : ""}>{line || (phase === "listen" ? t("vo.hint") : "")}</h2>
          {pending && (
            <div className="vo-pend">
              {pending.steps.map((s, i) => <p key={i}>{s.label}{s.warnings.map((w) => <em key={w}>{w}</em>)}</p>)}
              <div>
                <button type="button" className="vo-main" onClick={() => void settle(true)}>{t("vo.do")}</button>
                <button type="button" onClick={() => void settle(false)}>{t("vo.dont")}</button>
              </div>
            </div>
          )}
        </div>
      )}
      <p className="vo-foot">{t("vo.privacy")}</p>
    </div>
  );
}

/** Klang-Taste: öffnet das Gespräch. */
export function VoiceButton({ className = "", size = 18 }: { className?: string; size?: number }) {
  const { t } = useT();
  return (
    <button type="button" className={className} aria-label={t("vo.title")} title={t("vo.title")} onClick={() => window.dispatchEvent(new Event(VOICE_EVENT))}>
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden><path d="M4 10.5v3M8 7v10M12 4v16M16 7.5v9M20 10.5v3" /></svg>
    </button>
  );
}
