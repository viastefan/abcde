"use client";

import { useEffect, useRef } from "react";
import { nahe } from "@/lib/nahe";
import s from "./ultra.module.css";

/**
 * Der lebendige Grund von Ultra: Farbe läuft wie Tinte in Wasser ein und färbt die ganze Fläche immer wieder neu, Tiefblau, Blau, Flieder, Rosé, Sand (Stefan, 31.12.2026, morgens: „ultra krasser animiert, live einfärben").
 * Alle zwei Sekunden bricht an einer anderen Stelle eine neue Farbe auf und wächst mit fransigem Rand über die alte. Unter Finger oder Maus bricht sie genau dort auf. Links, wo der weiße Text steht, bleibt es dunkel genug zum Lesen.
 * Alle Stellen einer Seite teilen sich EINE Grafikfläche und eine Uhr (wie NelloSeide): gerechnet wird ein Bild, kopiert wird es in jede Karte. Ohne WebGL steht das gemalte Bild, bei „weniger Bewegung" ein Standbild.
 */
const B = 640, H = 420;
const FRAG = `#version 300 es
precision highp float;
uniform float t; uniform vec2 g; uniform vec4 tipp; out vec4 f; // tipp: Ort, Alter und Farbe des letzten Antippens
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7)))*43758.5453); }
float n(vec2 p){ vec2 i = floor(p), u = fract(p); u = u*u*(3. - 2.*u); return mix(mix(h(i), h(i + vec2(1., 0.)), u.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), u.x), u.y); }
float fbm(vec2 p){ return n(p)*.55 + n(p*2.1 + 7.)*.28 + n(p*4.3 + 3.)*.17; }
vec3 ton(float m){ m = mod(m, 6.);
  return m < 1. ? vec3(.06, .17, .74) : m < 2. ? vec3(.13, .50, 1.) : m < 3. ? vec3(.44, .36, .96) : m < 4. ? vec3(.96, .47, .62) : m < 5. ? vec3(1., .70, .52) : vec3(.22, .62, 1.); }
void main(){
  vec2 p = gl_FragCoord.xy/g.y; float z = t*.3, breit = g.x/g.y, lx = p.x/breit;
  // Der Stoff: zwei Wellen und ein Wirbel verbiegen alles, was darauf liegt.
  vec2 q = p + .13*vec2(sin(p.y*3.1 + z*1.7) + .5*sin(p.y*6.3 - z*1.3), sin(p.x*2.7 - z*1.5));
  q += .34*(vec2(fbm(q*1.7 + z*.6), fbm(q*1.7 + 9. - z*.5)) - .5);
  // Tinte: sechs Farben unterwegs, die jüngste liegt oben und wächst von ihrem Ursprung aus.
  float takt = t/2.1, nr = floor(takt), rest = fract(takt); vec3 c = ton(nr - 6.); float saum = 0.;
  for (int j = 5; j >= 0; j--) {
    float m = nr - float(j), alt = (float(j) + rest)/6.; vec2 o = vec2(breit*(.12 + .84*h(vec2(m, 3.))), .08 + .84*h(vec2(m, 8.)));
    float r = 2.3*(1. - pow(1. - alt, 1.7)), d = length(q - o) + .30*(fbm(q*3.2 + m*5. + z*.4) - .5) - r, da = smoothstep(.16, -.10, d);
    c = mix(c, ton(m), da); saum += exp(-d*d*160.)*(1. - alt)*.55;
  }
  if (tipp.z < 3.2) { float r = 1.5*(1. - exp(-tipp.z*1.5)), d = length(q - tipp.xy) + .26*(fbm(q*3.6 + z) - .5) - r, da = smoothstep(.14, -.10, d)*(1. - smoothstep(2., 3.2, tipp.z)); c = mix(c, ton(tipp.w), da); saum += exp(-d*d*190.)*(1. - tipp.z/3.2)*.7; }
  // Bahnen und feine Fäden wie Seide, dazu ein Lichtstreif, der darüberläuft.
  float x = dot(q, vec2(.72, .42)), bahn = .5 + .5*sin(x*17. + sin(z)*2.), faser = n(vec2(x*70., q.y*2. + z)) - .5, l = dot(p, vec2(.8, -.35)) - fract(t*.13)*2.8 + .8;
  c *= .82 + .24*bahn + .12*faser; c += vec3(.75, .86, 1.)*saum*(.35 + .65*lx) + vec3(.6, .75, 1.)*exp(-l*l*22.)*.22;
  // Weißer Text braucht einen dunklen Grund: links wird die Helligkeit gedeckelt, nach rechts darf sie leuchten.
  // Zu helles sinkt in Tiefblau statt in Grau: aus Sand und Rosé wird Pflaume, nie Braun.
  vec3 lin = pow(max(c, 0.), vec3(2.2)), tief = vec3(.018, .022, .42), w = vec3(.2126, .7152, .0722); float hell = dot(lin, w), grenze = mix(.13, .66, smoothstep(.40, .98, lx)), dt = dot(tief, w);
  c = pow(mix(tief, lin, clamp((grenze - dt)/max(hell - dt, .001), 0., 1.)), vec3(1./2.2));
  c += (h(gl_FragCoord.xy + fract(t)) - .5)*.02;
  f = vec4(c, 1.);
}`;

type Stelle = { c: HTMLCanvasElement; ctx: CanvasRenderingContext2D; da: boolean };
const stellen = new Set<Stelle>();
let flaeche: HTMLCanvasElement | null = null, gl: WebGL2RenderingContext | null = null, ortT: WebGLUniformLocation | null = null, ortTipp: WebGLUniformLocation | null = null, uhr = 0, letzte = 0;
const tipp = { x: 0, y: 0, t: -99, farbe: 0 };

function bereit() {
  if (gl && !gl.isContextLost()) return gl;
  if (!flaeche) { flaeche = document.createElement("canvas"); flaeche.width = B; flaeche.height = H; flaeche.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; }); }
  const g = flaeche.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!g) return null;
  const teil = (art: number, text: string) => { const x = g.createShader(art)!; g.shaderSource(x, text); g.compileShader(x); return x; }, pr = g.createProgram()!;
  g.attachShader(pr, teil(g.VERTEX_SHADER, "#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }")); g.attachShader(pr, teil(g.FRAGMENT_SHADER, FRAG)); g.linkProgram(pr);
  if (!g.getProgramParameter(pr, g.LINK_STATUS)) return null;
  g.useProgram(pr); g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const a = g.getAttribLocation(pr, "a"); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
  g.viewport(0, 0, B, H); g.uniform2f(g.getUniformLocation(pr, "g"), B, H); ortT = g.getUniformLocation(pr, "t"); ortTipp = g.getUniformLocation(pr, "tipp");
  return (gl = g);
}
function malen(t: number) {
  const g = bereit(); if (!g) return;
  g.uniform1f(ortT, t); g.uniform4f(ortTipp, tipp.x, tipp.y, t - tipp.t, tipp.farbe); g.drawArrays(g.TRIANGLES, 0, 3);
  for (const x of stellen) {
    if (!x.da) continue;
    const { width: b, height: h } = x.c, m = Math.max(b / B, h / H); // wie object-fit: cover
    x.ctx.drawImage(flaeche!, (B - b / m) / 2, (H - h / m) / 2, b / m, h / m, 0, 0, b, h); x.c.dataset.da = "1";
  }
}
// 30 Bilder je Sekunde reichen; das schont den Akku.
const lauf = (jetzt: number) => { uhr = requestAnimationFrame(lauf); if (document.hidden || jetzt - letzte < 32) return; letzte = jetzt; for (const x of stellen) if (x.da) { malen(jetzt / 1000 + 14); break; } };

/** Füllt den Behälter, in dem er liegt (der muss `position` und `overflow: hidden` haben). */
export default function UltraGrund() {
  const cv = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = cv.current!, ctx = c.getContext("2d"); if (!ctx) return;
    const x: Stelle = { c, ctx, da: false }, ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches; stellen.add(x);
    const mass = () => { const d = Math.min(window.devicePixelRatio || 1, 2), b = Math.round(c.clientWidth * d), h = Math.round(c.clientHeight * d); if (b && h && (b !== c.width || h !== c.height)) { c.width = b; c.height = h; if (x.da) malen(ruhig ? 16 : performance.now() / 1000 + 14); } };
    mass();
    const groesse = new ResizeObserver(mass); groesse.observe(c);
    const weg = nahe(c, (da) => { x.da = da; if (da && (ruhig || !c.dataset.da)) malen(ruhig ? 16 : performance.now() / 1000 + 14); }, "240px"); // erst rechnen, wenn die Karte in die Nähe kommt
    if (!uhr && !ruhig) uhr = requestAnimationFrame(lauf);
    // Finger oder Maus: die nächste Farbe bricht genau dort auf.
    const karte = c.parentElement!, tippen = (e: PointerEvent) => {
      const jetzt = performance.now() / 1000 + 14; if (ruhig || (e.type === "pointerenter" && jetzt - tipp.t < 2.4)) return;
      const k = c.getBoundingClientRect(), m = Math.max(k.width / B, k.height / H); // zurück durch „cover" auf die gemeinsame Fläche
      tipp.x = ((e.clientX - k.left - k.width / 2) / m + B / 2) / H; tipp.y = 1 - ((e.clientY - k.top - k.height / 2) / m + H / 2) / H; tipp.t = jetzt; tipp.farbe += 1;
    };
    karte.addEventListener("pointerenter", tippen); karte.addEventListener("pointerdown", tippen);
    return () => { karte.removeEventListener("pointerenter", tippen); karte.removeEventListener("pointerdown", tippen); groesse.disconnect(); weg(); stellen.delete(x); if (!stellen.size) { cancelAnimationFrame(uhr); uhr = 0; } };
  }, []);
  return <canvas ref={cv} className={s.grund} aria-hidden />;
}
