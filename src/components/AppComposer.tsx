"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import Iris from "./Iris";
import { useSpeechInput } from "@/lib/useSpeechInput";
import { DETAIL_BACK_EVENT, hasDetailBack } from "@/lib/detail-nav";

/**
 * KI-Chat (Stefan, 13.12.2026: „richtig machen, dickere Schrift, alles
 * smoother, genau über der Tastatur groß ausfahren, mit Medien — wie bei
 * festag.app").
 *
 * EIN Feld für alles: unten als ruhige Glas-Pille (Plus, Feld, Mikro,
 * Senden). Beim Antippen fährt es zur großen Karte aus und sitzt genau
 * über der Tastatur (visualViewport). Plus hängt Fotos oder ein
 * Kamerabild an (im Browser verkleinert, als JPEG an die KI). Gesendet
 * öffnet sich darüber das Gespräch als ganze Seite: deine Nachricht als
 * Sand-Blase, Iris antwortet darunter in kräftiger Schrift, beim Denken
 * die Iris mit schimmerndem Wort und Sekunden. Das Feld bleibt dasselbe
 * und wandert mit — kein zweites Eingabefeld.
 *
 * Was die KI darf, entscheidet weiter der Server nach Tarif
 * (/api/ai/ask, lib/ai/plan.ts). Verändernde Schritte stehen als Karte
 * mit „Ausführen" — nie direkt.
 */

type Pending = { id: string; items: { label: string; warnings: string[] }[] };
type Attach = { url: string; data: string; mediaType: string };
type Msg = {
  id: string;
  role: "user" | "assistant";
  text: string;
  images?: string[];
  pending?: Pending | null;
  thinking?: boolean;
  error?: boolean;
};

const HINTS = ["Wer arbeitet heute?", "Welche Aufgaben sind offen?", "Plane Maria morgen 8 bis 12 Uhr ein", "Schreib dem Team eine Nachricht"];
const THOUGHTS = ["Iris liest den Plan", "Iris prüft das Team", "Iris denkt nach", "Iris formuliert"];
const STORE = "schifta:ki-chat";

const uid = () => Math.random().toString(36).slice(2, 10);

/** Bild im Browser verkleinern (max. 1600 px, JPEG) — klein genug für den Server. */
async function shrink(file: File): Promise<Attach | null> {
  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement | null>((res) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = () => res(null);
    i.src = url;
  });
  if (!img) {
    URL.revokeObjectURL(url);
    return null;
  }
  const max = 1600;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * k));
  const h = Math.max(1, Math.round(img.naturalHeight * k));
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  c.getContext("2d")?.drawImage(img, 0, 0, w, h);
  const dataUrl = c.toDataURL("image/jpeg", 0.82);
  return { url, data: dataUrl.split(",")[1] || "", mediaType: "image/jpeg" };
}

/** **fett** im Antworttext — sonst reiner Text. */
function Rich({ text }: { text: string }) {
  const paras = text.split(/\n{2,}/);
  return (
    <>
      {paras.map((p, i) => (
        <p key={i} className={i ? "mt-3" : ""}>
          {p.split(/(\*\*[^*]+\*\*)/g).map((part, j) =>
            part.startsWith("**") && part.endsWith("**") ? (
              <strong key={j} className="font-extrabold">
                {part.slice(2, -2)}
              </strong>
            ) : (
              <span key={j} className="whitespace-pre-wrap">
                {part}
              </span>
            ),
          )}
        </p>
      ))}
    </>
  );
}

function Thinking() {
  const [t, setT] = useState(0);
  const [i, setI] = useState(0);
  useEffect(() => {
    const start = Date.now();
    const iv = window.setInterval(() => setT(Math.floor((Date.now() - start) / 1000)), 500);
    const iw = window.setInterval(() => setI((x) => (x + 1) % THOUGHTS.length), 2600);
    return () => {
      window.clearInterval(iv);
      window.clearInterval(iw);
    };
  }, []);
  return (
    <div className="flex items-center gap-2.5">
      <Iris size={28} tone="farben" state="thinking" />
      <span key={i} className="kc-shimmer kc-rise text-[17px] font-bold">
        {THOUGHTS[i]}
      </span>
      {t >= 2 && <span className="text-[16px] font-semibold tabular-nums text-faint">{t} s</span>}
    </div>
  );
}

function RoundKey({ label, onClick, children }: { label: string; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} className="kc-key grid h-11 w-11 place-items-center rounded-full transition active:scale-90">
      {children}
    </button>
  );
}

export default function AppComposer({ isAdmin }: { isAdmin: boolean }) {
  const [text, setText] = useState("");
  const [focus, setFocus] = useState(false);
  const [hint, setHint] = useState(0);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [chat, setChat] = useState(false);
  const [busy, setBusy] = useState(false);
  const [atts, setAtts] = useState<Attach[]>([]);
  const [plus, setPlus] = useState(false);
  const [kb, setKb] = useState(0);
  const [dockH, setDockH] = useState(72);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<HTMLInputElement>(null);
  const picRef = useRef<HTMLInputElement>(null);
  void isAdmin;

  // In einer Detail-Ansicht (Aufgabe, Panel) steht das Feld nicht im Weg.
  const [inDetail, setInDetail] = useState(false);
  useEffect(() => {
    setInDetail(hasDetailBack());
    const on = (e: Event) => setInDetail(Boolean((e as CustomEvent<boolean>).detail));
    window.addEventListener(DETAIL_BACK_EVENT, on);
    window.addEventListener("schifta:detail-open", on);
    return () => {
      window.removeEventListener(DETAIL_BACK_EVENT, on);
      window.removeEventListener("schifta:detail-open", on);
    };
  }, []);

  // Gespräch der Sitzung behalten (nur Text, keine Bilder).
  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(STORE);
      if (raw) setMsgs((JSON.parse(raw) as Msg[]).filter((m) => !m.thinking).map((m) => ({ ...m, images: undefined, pending: null })));
    } catch {}
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE, JSON.stringify(msgs.filter((m) => !m.thinking).map((m) => ({ id: m.id, role: m.role, text: m.text, error: m.error }))));
    } catch {}
  }, [msgs]);

  // Tastatur: das Feld sitzt genau darüber.
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return;
    const on = () => setKb(Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop)));
    vv.addEventListener("resize", on);
    vv.addEventListener("scroll", on);
    on();
    return () => {
      vv.removeEventListener("resize", on);
      vv.removeEventListener("scroll", on);
    };
  }, []);

  // Höhe des Feldes messen — der Verlauf hält so viel Platz frei.
  useLayoutEffect(() => {
    const el = dockRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setDockH(el.offsetHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Feld wächst mit dem Text (bis 6 Zeilen) — weich: erst ohne
  // Übergang messen, dann von der alten zur neuen Höhe gleiten.
  useLayoutEffect(() => {
    const ta = taRef.current;
    if (!ta) return;
    const prev = ta.style.height;
    ta.style.transition = "none";
    ta.style.height = "0px";
    const next = `${Math.min(ta.scrollHeight, 168)}px`;
    ta.style.height = prev || next;
    void ta.offsetHeight;
    ta.style.transition = "";
    ta.style.height = next;
  }, [text, focus, chat]);

  useEffect(() => {
    if (focus || text) return;
    const iv = window.setInterval(() => setHint((h) => (h + 1) % HINTS.length), 3600);
    return () => window.clearInterval(iv);
  }, [focus, text]);

  // Gespräch offen: Seite darunter steht still, Esc schließt.
  useEffect(() => {
    if (!chat) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setChat(false);
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [chat]);

  // Neue Nachricht: weich ans Ende.
  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: "smooth" }));
  }, [msgs, chat, kb]);

  const base = useRef("");
  const speech = useSpeechInput({
    onInterim: (t) => setText(base.current ? `${base.current} ${t}` : t),
    onFinal: (t) => {
      const next = base.current ? `${base.current} ${t}` : t;
      base.current = next;
      setText(next);
    },
  });

  async function addFiles(files: FileList | null) {
    setPlus(false);
    if (!files?.length) return;
    const list = Array.from(files).slice(0, 3 - atts.length);
    const out = (await Promise.all(list.map(shrink))).filter(Boolean) as Attach[];
    setAtts((a) => [...a, ...out].slice(0, 3));
    taRef.current?.focus();
  }

  const send = useCallback(async () => {
    const v = text.trim();
    if ((!v && !atts.length) || busy) {
      if (!v) taRef.current?.focus();
      return;
    }
    if (speech.listening) speech.stop();
    const question = v || "Was siehst du auf dem Bild?";
    const images = atts;
    const history = msgs.filter((m) => !m.thinking && !m.error && m.text).map((m) => ({ role: m.role, text: m.text }));
    const thinkId = uid();
    setMsgs((m) => [
      ...m,
      { id: uid(), role: "user", text: question, images: images.map((a) => a.url) },
      { id: thinkId, role: "assistant", text: "", thinking: true },
    ]);
    setText("");
    base.current = "";
    setAtts([]);
    setChat(true);
    setBusy(true);
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: question, history, images: images.map((a) => ({ data: a.data, mediaType: a.mediaType })) }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    setMsgs((m) =>
      m.map((x) => {
        if (x.id !== thinkId) return x;
        if (!res?.ok || !data) return { ...x, thinking: false, error: true, text: data?.error || "Das hat nicht geklappt — bitte noch einmal." };
        const pending = typeof data.pendingId === "string" && Array.isArray(data.pending) && data.pending.length ? { id: data.pendingId, items: data.pending } : null;
        return { ...x, thinking: false, text: typeof data.reply === "string" && data.reply ? data.reply : "Erledigt.", pending };
      }),
    );
  }, [text, atts, busy, msgs, speech]);

  async function decide(msg: Msg, ok: boolean) {
    if (!msg.pending || busy) return;
    const pendingId = msg.pending.id;
    setMsgs((m) => m.map((x) => (x.id === msg.id ? { ...x, pending: null } : x)));
    if (!ok) {
      void fetch("/api/ai/ask", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancel: true, pendingId }) }).catch(() => null);
      setMsgs((m) => [...m, { id: uid(), role: "assistant", text: "Gut, nichts geändert." }]);
      return;
    }
    const thinkId = uid();
    setMsgs((m) => [...m, { id: thinkId, role: "assistant", text: "", thinking: true }]);
    setBusy(true);
    const res = await fetch("/api/ai/ask", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: true, pendingId }),
    }).catch(() => null);
    const data = res ? await res.json().catch(() => null) : null;
    setBusy(false);
    setMsgs((m) =>
      m.map((x) =>
        x.id === thinkId
          ? res?.ok
            ? { ...x, thinking: false, text: data?.reply || "Ausgeführt." }
            : { ...x, thinking: false, error: true, text: data?.error || "Das hat nicht geklappt — bitte noch einmal." }
          : x,
      ),
    );
    if (res?.ok) window.dispatchEvent(new Event("schifta:shifts-changed"));
  }

  const open = focus || Boolean(text) || atts.length > 0 || chat;

  // Öffnen/Schließen weich (13.12.2026): die Höhe des Kastens gleitet
  // von der alten zur neuen Form (FLIP), die Tasten blenden mit.
  const boxRef = useRef<HTMLFormElement>(null);
  const boxH = useRef(0);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const to = box.offsetHeight;
    const from = boxH.current;
    boxH.current = to;
    if (!from || from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    box.animate(
      [{ height: `${from}px`, overflow: "hidden" }, { height: `${to}px`, overflow: "hidden" }],
      { duration: 420, easing: "cubic-bezier(.32,.72,0,1)" },
    );
    box.querySelectorAll<HTMLElement>(".kc-plusbtn, .kc-mic, .kc-send").forEach((el, i) =>
      el.animate([{ opacity: 0, transform: "scale(.82)" }, { opacity: 1, transform: "scale(1)" }], {
        duration: 360, delay: 60 + i * 30, easing: "cubic-bezier(.32,.72,0,1)", fill: "backwards",
      }),
    );
  }, [open]);
  useEffect(() => {
    const box = boxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => { boxH.current = box.offsetHeight; });
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  // Erst NACH allen Hooks zurückkehren (sonst React-Fehler 300 beim
  // Wechsel in eine Detail-Ansicht, 14.12.2026).
  if (inDetail && !chat) return null;
  const ready = Boolean(text.trim()) || atts.length > 0;
  // iOS verkleinert in der installierten App manchmal die ganze Seite statt
  // nur den sichtbaren Bereich: dann ist kb 0, der Abstand für den
  // Home-Balken (safe-area) bliebe aber stehen und das Feld schwebt mit
  // einer Lücke über der Tastatur. Mit Fokus am Touch-Gerät darum dicht dran.
  const touch = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
  const bottom = kb > 0 ? kb + 6 : focus && touch ? 6 : undefined;

  return (
    <>
      <div aria-hidden className="h-24 lg:hidden" />

      {/* Gespräch als ganze Seite */}
      {chat && (
        <div className="kc-chat" role="dialog" aria-label="Gespräch mit Iris">
          <div className="kc-head">
            <RoundKey
              label="Neues Gespräch"
              onClick={() => {
                setMsgs([]);
                setChat(false);
              }}
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z" />
              </svg>
            </RoundKey>
            <span className="flex items-center gap-2 text-[18px] font-extrabold tracking-[-0.03em]">
              <Iris size={22} tone={busy ? "farben" : "grau"} state={busy ? "thinking" : "idle"} />
              Iris
            </span>
            <RoundKey label="Schließen" onClick={() => setChat(false)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </RoundKey>
          </div>
          <div ref={listRef} className="kc-list" style={{ paddingBottom: dockH + (kb || 0) + 40 }}>
            <div className="mx-auto flex max-w-xl flex-col gap-7 px-5">
              {msgs.map((m) =>
                m.role === "user" ? (
                  <div key={m.id} className="kc-rise flex flex-col items-end gap-2">
                    {m.images && m.images.length > 0 && (
                      <div className="flex gap-2">
                        {m.images.map((u) => (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img key={u} src={u} alt="" className="h-28 w-28 rounded-[20px] object-cover" />
                        ))}
                      </div>
                    )}
                    <p className="kc-bubble max-w-[86%] whitespace-pre-wrap rounded-[24px] px-4 py-3 text-[17px] font-semibold leading-[1.45]">{m.text}</p>
                  </div>
                ) : m.thinking ? (
                  <Thinking key={m.id} />
                ) : (
                  <div key={m.id} className="kc-rise">
                    <div className={`text-[18px] font-semibold leading-[1.55] tracking-[-0.01em] ${m.error ? "text-danger" : ""}`}>
                      <Rich text={m.text} />
                    </div>
                    {m.pending && m.pending.items.length > 0 && (
                      <div className="mom-card mt-4 rounded-[26px] p-4">
                        <ul className="flex flex-col gap-2.5">
                          {m.pending.items.map((a, i) => (
                            <li key={i} className="text-[17px] font-bold leading-snug">
                              {a.label}
                              {a.warnings.map((w) => (
                                <span key={w} className="tg tg-violet mt-1.5 block rounded-2xl px-3 py-2 text-[15px] font-semibold">
                                  {w}
                                </span>
                              ))}
                            </li>
                          ))}
                        </ul>
                        <div className="mt-4 flex gap-2">
                          <button
                            type="button"
                            onClick={() => void decide(m, true)}
                            disabled={busy}
                            className="h-11 flex-1 rounded-full bg-ink text-[16px] font-bold text-paper transition active:scale-[.97] disabled:opacity-50"
                          >
                            Ausführen
                          </button>
                          <button
                            type="button"
                            onClick={() => void decide(m, false)}
                            disabled={busy}
                            className="h-11 rounded-full bg-fill px-5 text-[16px] font-bold text-soft transition active:scale-[.97] disabled:opacity-50"
                          >
                            Abbrechen
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      )}

      {/* Das eine Feld */}
      <div ref={dockRef} className={`kc-dock ${open ? "is-open" : ""} ${chat ? "in-chat" : ""} ${bottom !== undefined ? "has-kb" : ""}`} style={bottom !== undefined ? { bottom } : undefined}>
        {plus && (
          <div className="kc-plus kc-rise" role="menu">
            <button type="button" role="menuitem" onClick={() => camRef.current?.click()} className="kc-plus-row">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M4 8h3l2-3h6l2 3h3v11H4z" />
                <circle cx="12" cy="13" r="3.5" />
              </svg>
              Kamera
            </button>
            <button type="button" role="menuitem" onClick={() => picRef.current?.click()} className="kc-plus-row">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="3" y="4" width="18" height="16" rx="3" />
                <circle cx="9" cy="10" r="1.8" />
                <path d="m21 16-5-5-9 9" />
              </svg>
              Fotos
            </button>
          </div>
        )}
        <input ref={camRef} type="file" accept="image/*" capture="environment" hidden onChange={(e) => void addFiles(e.target.files).finally(() => (e.target.value = ""))} />
        <input ref={picRef} type="file" accept="image/*" multiple hidden onChange={(e) => void addFiles(e.target.files).finally(() => (e.target.value = ""))} />
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          ref={boxRef}
          className="kc-box"
        >
          {atts.length > 0 && (
            <div className="kc-atts">
              {atts.map((a, i) => (
                <span key={a.url} className="kc-rise relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={a.url} alt="" className="h-16 w-16 rounded-[16px] object-cover" />
                  <button
                    type="button"
                    onClick={() => setAtts((x) => x.filter((_, j) => j !== i))}
                    aria-label="Bild entfernen"
                    className="absolute -right-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-ink text-paper"
                  >
                    <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden>
                      <path d="M6 6l12 12M18 6L6 18" />
                    </svg>
                  </button>
                </span>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={() => setPlus((p) => !p)}
            aria-label="Foto anhängen"
            aria-expanded={plus}
            className={`kc-plusbtn grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${plus ? "is-on" : ""}`}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden>
              <path d="M12 5v14M5 12h14" />
            </svg>
          </button>
          <span className="kc-field relative min-w-0">
            <textarea
              data-own-grow=""
              ref={taRef}
              value={text}
              rows={1}
              onChange={(e) => setText(e.target.value)}
              onFocus={() => {
                setFocus(true);
                setPlus(false);
              }}
              onBlur={() => setFocus(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                  e.preventDefault();
                  void send();
                }
              }}
              aria-label="Iris fragen oder steuern"
              enterKeyHint="send"
              className="kc-ta block w-full resize-none bg-transparent outline-none"
            />
            {!text && (
              <span key={chat ? "c" : hint} className="kc-hint pointer-events-none absolute inset-x-0 top-0 block truncate">
                {chat ? "Antworten …" : HINTS[hint]}
              </span>
            )}
          </span>
          {speech.supported && (
            <button
              type="button"
              onClick={() => {
                if (speech.listening) speech.stop();
                else {
                  base.current = text.trim();
                  speech.start();
                }
              }}
              aria-label={speech.listening ? "Diktat beenden" : "Diktieren"}
              className={`kc-mic grid h-10 w-10 shrink-0 place-items-center rounded-full transition active:scale-90 ${speech.listening ? "is-on" : ""}`}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <rect x="9" y="3" width="6" height="12" rx="3" />
                <path d="M5 11a7 7 0 0 0 14 0M12 18v3" />
              </svg>
            </button>
          )}
          <button type="submit" aria-label="Senden" disabled={busy} className={`kc-send ${ready ? "is-ready" : ""}`}>
            {busy ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden />
            ) : (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
              </svg>
            )}
          </button>
        </form>
      </div>
    </>
  );
}
