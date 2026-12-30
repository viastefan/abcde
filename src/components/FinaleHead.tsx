"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useT } from "@/lib/i18n/client";

/**
 * Abschluss: Überschrift wechselt zwischen fünf Sätzen wie durch Liquid Glass (Unschärfe, Verzerrung,
 * eine Glasscheibe fährt darüber). Daneben die Taste zum Verbinden eines Agenten: ein Klick kopiert
 * die Anweisung samt MCP-Adresse in die Zwischenablage.
 */
const KEYS = ["site.finale.v0", "site.finale.h2", "site.finale.v2", "site.finale.v3", "site.finale.v4", "site.finale.v5"];

/** Wörter einzeln einblenden (kurze Staffel, ruhig). Erster Satz kräftig, Rest grau wie bei splitLead. */
function Woerter({ text }: { text: string }) {
  const m = /^(.+?[.!?:])\s+(.+)$/.exec(text.trim());
  let n = 0;
  const wort = (z: string) => z.split(/\s+/).filter(Boolean).map((w) => (
    <span key={n} className="lg-wd" style={{ ["--w" as string]: n++ }}>{w}{" "}</span>
  ));
  if (!m) return <>{wort(text)}</>;
  const a = wort(m[1]);
  return <>{a}<span className="lead-soft">{wort(m[2])}</span></>;
}

export default function FinaleHead(props: { introKey?: string; ctaKey?: string; ctaHref?: string }) {
  const { t } = useT();
  const [i, setI] = useState(0);
  const [kopiert, setKopiert] = useState(false);
  const [ruhig, setRuhig] = useState(false);
  const sicht = useRef(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setRuhig(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    const el = box.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([e]) => { sicht.current = e.isIntersecting; }, { threshold: 0.3 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (ruhig) return;
    const id = window.setInterval(() => { if (sicht.current) setI((n) => (n + 1) % KEYS.length); }, 4200);
    return () => window.clearInterval(id);
  }, [ruhig]);

  const kopieren = async () => {
    const url = `${window.location.origin}/api/mcp`;
    const text = t("site.finale.agentp", { u: url });
    try { await navigator.clipboard.writeText(text); } catch {
      const ta = document.createElement("textarea"); ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand("copy"); } catch { /* ignorieren */ }
      ta.remove();
    }
    setKopiert(true);
    window.setTimeout(() => setKopiert(false), 1800);
  };

  return (
    <div ref={box}>
      {props.introKey ? <p className="finale-intro">{t(props.introKey)}</p> : null}
      <div className="lg-wrap">
        <div className="lg-in">
          <h2 className="finale-h mx-auto lg-h" key={i} aria-live="polite"><Woerter text={t(KEYS[i])} /></h2>
        </div>
      </div>
      <div className="finale-acts">
        <Link prefetch={false} href={props.ctaHref ?? "/register?von=finale"} className="site-btn inline-flex h-12 items-center rounded-full px-7 text-[16px] font-bold transition">
          {props.ctaKey ? t(props.ctaKey) : t("site.cta.start")}
        </Link>
        <button type="button" className="fa-pill" onClick={kopieren}>
          <span className="fa-ico" aria-hidden>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/bunt/zauber.png" alt="" width={22} height={22} draggable={false} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/bunt/schluessel.png" alt="" width={22} height={22} draggable={false} />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/icons3d/bunt/geraet.png" alt="" width={22} height={22} draggable={false} />
          </span>
          <span className="fa-t">{kopiert ? t("site.finale.copied") : t("site.finale.agent")}</span>
          <svg className="fa-cp" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {kopiert ? <path d="M5 12.5l4.5 4.5L19 7.5" /> : <><rect x="9" y="9" width="11" height="11" rx="2.5" /><path d="M5 15V6.5A2.5 2.5 0 0 1 7.5 4H15" /></>}
          </svg>
        </button>
      </div>
    </div>
  );
}
