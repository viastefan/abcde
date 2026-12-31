"use client";

import { useEffect, useRef, useState, type PointerEvent } from "react";
import Logo from "@/components/Logo";
import { prefersReducedMotion, useInView } from "@/components/site/useInView";
import g from "./seite.module.css";
import s from "./recht.module.css";

type Angabe = { was: string; wert: string; zeilen?: string[]; href?: string };
/** Impressum als Visitenkarte in 3D (Stefan, 31.12.2026), auf ruhigem Grund, nur ihre Vorderseite hat Farbe: kippt mit der Maus, dreht sich beim Tippen um. Darunter alle Angaben groß, ein Tipp kopiert sie. */
export default function Visitenkarte({ name, marke, strasse, ort, angaben }: { name: string; marke: string; strasse: string; ort: string; angaben: Angabe[] }) {
  const { ref, visible } = useInView<HTMLDivElement>(0.4), karte = useRef<HTMLButtonElement>(null);
  const [rueck, setRueck] = useState(false), [kopiert, setKopiert] = useState("");
  useEffect(() => { if (!visible) return; const w = setTimeout(() => setRueck(true), prefersReducedMotion() ? 0 : 1100); return () => clearTimeout(w); }, [visible]);
  const kippen = (e: PointerEvent<HTMLElement>) => { const k = karte.current; if (!k || e.pointerType !== "mouse") return; const r = e.currentTarget.getBoundingClientRect(); k.style.setProperty("--kx", `${((e.clientX - r.left) / r.width - 0.5) * 34}deg`); k.style.setProperty("--ky", `${((e.clientY - r.top) / r.height - 0.5) * -26}deg`); };
  const kopieren = async (a: Angabe) => { try { await navigator.clipboard.writeText(a.wert); setKopiert(a.was); setTimeout(() => setKopiert((x) => (x === a.was ? "" : x)), 1600); } catch { /* Text lässt sich weiter markieren */ } };
  return (
    <>
      <div ref={ref} className={`${g.buehne} ${s.tisch}`} onPointerMove={kippen}>
        <button ref={karte} type="button" className={s.karte} data-rueck={rueck || undefined} aria-label="Visitenkarte umdrehen" onClick={() => setRueck((x) => !x)}>
          <span className={s.vorn}><Logo size={54} tone="light" flach /></span>
          <span className={s.hinten}><span><b>{name}</b>{marke}</span><span>{strasse}<br />{ort}</span><Logo size={24} flach /></span>
        </button>
      </div>
      <dl className={s.angaben}>
        {angaben.map((a) => (
          <div key={a.was} data-kopiert={kopiert === a.was || undefined}>
            <dt>{a.was}</dt><dd>{(a.zeilen ?? [a.wert]).map((z, i) => <span key={z}>{i ? <br /> : null}{a.href ? <a href={a.href}>{z}</a> : z}</span>)}</dd>
            <button type="button" onClick={() => kopieren(a)} aria-label={`${a.was} kopieren`}>{kopiert === a.was ? "Kopiert" : "Kopieren"}</button>
          </div>
        ))}
      </dl>
    </>
  );
}
