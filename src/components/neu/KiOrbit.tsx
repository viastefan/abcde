"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import BrandLogo, { type BrandId } from "@/components/BrandLogo";
import { useT } from "@/lib/i18n/client";
import { nahe } from "@/lib/nahe";
import s from "./orbit.module.css";

/**
 * „Eigene KI? Optional.": Nellos blaue Seide liegt ganz flach im blauen Kasten, die Zeichen der KI-Dienste schweben darüber und kreisen räumlich, vorn groß, hinten klein
 * (Stefan, 31.12.2026, 10:56: „mach ihn wieder wie davor und geileren flachen Orbit, darüber die Dinger kreisen 3D").
 * Unten steht „Antworte mit Claude, ChatGPT, Gemini …": der Kreis springt Zeichen für Zeichen weiter, das vordere hebt sich, vom Aufkommen läuft eine Welle durchs Tuch
 * und der Name tippt sich ein (Stefan, 31.12.2026: „antworte mit Gemini, ChatGPT, Claude, geil animiert, schnell"). Ein Tipp auf ein Zeichen holt es nach vorn.
 * Die Höhe des Stoffs wird zweimal gerechnet, hier und im Shader, mit derselben Formel: so folgt der Schatten jedes Zeichens der Welle unter ihm.
 * Ohne WebGL bleibt eine gemalte Ellipse stehen, bei „weniger Bewegung" ein Standbild.
 */
const KI: [BrandId, string, string][] = [["claude", "Claude", "#d97757"], ["openai", "ChatGPT", "#141414"], ["gemini", "Gemini", "#7d6bd6"], ["meta", "Muse", "#0866ff"], ["cursor", "Cursor", "#141414"]];
const N = KI.length, SCHRITT = (Math.PI * 2) / N, TAKT = 1500; // ms, so lange steht jeder Name
const ANTWORTE: Record<string, string> = { de: "Antworte mit", en: "Answer with", ru: "Отвечает", pl: "Odpowiada" };
const NEIGUNG = 0.4, SIN = Math.sin(NEIGUNG), COS = Math.cos(NEIGUNG), FERNE = 4.4, BAHN = 0.8, MARKE = 0.17, SCHWEBT = 0.27;

const HOEHE = `
float hoehe(vec2 p){
  float r = length(p), rand = .5 + .3*r*r;
  float h = (.062*sin(2.7*p.x + 1.5*p.y - t*.95) + .05*sin(-1.8*p.x + 3.2*p.y + t*.72 + 1.2) + .03*sin(5.2*p.x - 2.6*p.y + t*1.3) + .012*sin(9.*p.x + 3.*p.y - t*1.1))*rand;
  for (int i = 0; i < ${N}; i++) { vec2 d = p - k[i]; h -= .018*exp(-dot(d, d)/.05); }
  float w = length(p - vec2(0., ${BAHN})), lauf = stoss*2.1; // Welle vom Aufkommen des vorderen Zeichens
  h += .05*exp(-stoss*1.9 - w*.55)*sin(9.*(w - lauf))*smoothstep(lauf + .1, lauf - .25, w);
  return h;
}`;
const VERT = `#version 300 es
precision highp float;
in vec2 a; uniform float t; uniform float stoss; uniform vec2 k[${N}]; uniform vec4 bild; // Radius und Mitte in Clip-Einheiten
out vec2 p; out vec3 n; out float tief;
${HOEHE}
void main(){
  float w = a.y, saum = 1. + .016*sin(3.*w + t*.5) + .01*sin(5.*w - t*.8);
  p = a.x*saum*vec2(cos(w), sin(w));
  float h = hoehe(p), e = .012;
  n = normalize(vec3(hoehe(p - vec2(e, 0.)) - hoehe(p + vec2(e, 0.)), 2.*e, hoehe(p - vec2(0., e)) - hoehe(p + vec2(0., e))));
  tief = p.y*${COS.toFixed(5)} + h*${SIN.toFixed(5)};
  float q = ${FERNE.toFixed(1)}/(${FERNE.toFixed(1)} - tief);
  vec2 o = vec2(p.x, h*${COS.toFixed(5)} - p.y*${SIN.toFixed(5)})*q;
  gl_Position = vec4(o*bild.xy + bild.zw, -tief*.5, 1.);
}`;
const FRAG = `#version 300 es
precision highp float;
in vec2 p; in vec3 n; in float tief; uniform float t; uniform float stoss; uniform vec2 k[${N}]; out vec4 f;
void main(){
  vec3 N = normalize(n), V = vec3(0., ${SIN.toFixed(5)}, ${COS.toFixed(5)}); if (dot(N, V) < 0.) N = -N;
  float r = length(p), dreh = .5 + .16*sin(t*.11), x = dot(p, vec2(cos(dreh), -sin(dreh))), y = dot(p, vec2(sin(dreh), cos(dreh)));
  // Dieselben Farben wie Nellos Welle: Eisblau, Hellblau, Blau, die dunkle Falte, wieder hell.
  float u = x*.62 + .13*sin(2.1*y + t*.27) + .05*sin(t*.19 + 1.) + N.x*.1;
  vec3 c = mix(vec3(.84, .93, 1.), vec3(.40, .77, 1.), smoothstep(-.62, -.3, u));
  c = mix(c, vec3(.13, .47, .98), smoothstep(-.32, -.03, u));
  c = mix(c, vec3(.05, .16, .66), smoothstep(-.05, .1, u));
  c = mix(c, vec3(.30, .52, .98), smoothstep(.12, .29, u));
  c = mix(c, vec3(.80, .89, 1.), smoothstep(.27, .56, u));
  // Licht von links hinten, weicher Glanz auf den Wellen, helle Kante am Saum.
  vec3 L = normalize(vec3(-.55, .8, -.42)), H = normalize(L + V);
  float hell = dot(N, L), glanz = pow(max(dot(N, H), 0.), 26.);
  c *= mix(vec3(.50, .66, 1.02), vec3(1.06), smoothstep(.35, .98, hell)); c += vec3(.7, .85, 1.)*glanz*.3; c += vec3(.35, .55, .9)*pow(1. - max(dot(N, V), 0.), 3.)*.4;
  c = mix(c, vec3(.93, .97, 1.), smoothstep(.955, .992, r)*.75);
  // Schatten der Marken, dicht am Rand am tiefsten.
  float sch = 0.;
  for (int i = 0; i < ${N}; i++) { vec2 d = (p - k[i] - vec2(.035, .03)); sch = max(sch, 1. - smoothstep(${(MARKE * 0.8).toFixed(3)}, ${(MARKE * 1.75).toFixed(3)}, length(d))); }
  c = mix(c, c*vec3(.18, .28, .62), sch*sch*.72);
  float w = length(p - vec2(0., ${BAHN})) - stoss*2.1; c += vec3(.55, .82, 1.)*exp(-w*w/.012)*exp(-stoss*2.4)*.75;
  float a = .97; f = vec4(c*a, a);
}`;

/** Dieselbe Höhe wie im Shader. */
function hoehe(x: number, y: number, t: number, k: Float32Array, stoss: number) {
  const rand = 0.5 + 0.3 * (x * x + y * y);
  let h = (0.062 * Math.sin(2.7 * x + 1.5 * y - t * 0.95) + 0.05 * Math.sin(-1.8 * x + 3.2 * y + t * 0.72 + 1.2) + 0.03 * Math.sin(5.2 * x - 2.6 * y + t * 1.3) + 0.012 * Math.sin(9 * x + 3 * y - t * 1.1)) * rand;
  for (let i = 0; i < N; i++) { const dx = x - k[i * 2], dy = y - k[i * 2 + 1]; h -= 0.018 * Math.exp(-(dx * dx + dy * dy) / 0.05); }
  const w = Math.hypot(x, y - BAHN), lauf = stoss * 2.1, z = Math.min(1, Math.max(0, (lauf + 0.1 - w) / 0.35));
  h += 0.05 * Math.exp(-stoss * 1.9 - w * 0.55) * Math.sin(9 * (w - lauf)) * z * z * (3 - 2 * z);
  return h;
}

export default function KiOrbit() {
  const { lang } = useT(), huelle = useRef<HTMLDivElement>(null), flaeche = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const h = huelle.current!, cv = flaeche.current!, marken = [...h.querySelectorAll<HTMLElement>("[data-ki]")], wort = h.querySelector<HTMLElement>("[data-wort]")!, namen = [...wort.querySelectorAll("em")];
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches, k = new Float32Array(N * 2);
    let gl: WebGL2RenderingContext | null = null, ort: Record<string, WebGLUniformLocation | null> = {}, zahl = 0, B = 0, H = 0, R = 0, uhr = 0, t = 2.4, vorher = 0;
    let ziel = 0, stelle = 0, tempo = 0, stoss = 9, wartet = false, seit = 0;

    /** Das Feld ist immer genau so breit wie der Name darin. */
    const breite = () => { wort.style.width = `${Math.ceil(namen[((ziel % N) + N) % N].offsetWidth)}px`; };
    const weiter = (n: number) => {
      const i = ((n % N) + N) % N, da = ((ziel % N) + N) % N;
      ziel = n; seit = 0; wartet = true;
      namen.forEach((x, j) => { if (j === da && j !== i) x.dataset.weg = ""; else delete x.dataset.weg; if (j === i) x.dataset.an = ""; else delete x.dataset.an; });
      breite();
    };
    const mass = () => {
      B = h.clientWidth; H = h.clientHeight; R = Math.min(B * 0.45, 176, (H - 56) * 0.8); breite();
      const d = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(B * d); cv.height = Math.round(H * d);
      h.style.setProperty("--mitte", `${((H - 56) * 0.55).toFixed(1)}px`); h.style.setProperty("--marke", `${(R * MARKE * 2).toFixed(1)}px`);
    };
    const bereit = () => {
      gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
      if (!gl) return;
      const g = gl, teil = (art: number, text: string) => { const x = g.createShader(art)!; g.shaderSource(x, text); g.compileShader(x); return x; }, pr = g.createProgram()!;
      g.attachShader(pr, teil(g.VERTEX_SHADER, VERT)); g.attachShader(pr, teil(g.FRAGMENT_SHADER, FRAG)); g.linkProgram(pr);
      if (!g.getProgramParameter(pr, g.LINK_STATUS)) { gl = null; return; }
      g.useProgram(pr);
      const RINGE = 56, ECKEN = 144, p: number[] = [], i: number[] = [];
      for (let r = 0; r <= RINGE; r++) for (let w = 0; w <= ECKEN; w++) p.push(r / RINGE, (w / ECKEN) * Math.PI * 2);
      for (let r = 0; r < RINGE; r++) for (let w = 0; w < ECKEN; w++) { const a = r * (ECKEN + 1) + w, b = a + ECKEN + 1; i.push(a, b, a + 1, a + 1, b, b + 1); }
      zahl = i.length;
      g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ARRAY_BUFFER, new Float32Array(p), g.STATIC_DRAW);
      g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, g.createBuffer()); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint16Array(i), g.STATIC_DRAW);
      const a = g.getAttribLocation(pr, "a"); g.enableVertexAttribArray(a); g.vertexAttribPointer(a, 2, g.FLOAT, false, 0, 0);
      ort = { t: g.getUniformLocation(pr, "t"), stoss: g.getUniformLocation(pr, "stoss"), k: g.getUniformLocation(pr, "k[0]"), bild: g.getUniformLocation(pr, "bild") };
      g.enable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    };
    const malen = () => {
      for (let i = 0; i < N; i++) { const w = Math.PI / 2 + (i - stelle) * SCHRITT; k[i * 2] = Math.cos(w) * BAHN; k[i * 2 + 1] = Math.sin(w) * BAHN; }
      if (gl && !gl.isContextLost()) {
        gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(ort.t, t); gl.uniform1f(ort.stoss, stoss); gl.uniform2fv(ort.k, k); gl.uniform4f(ort.bild, (R * 2) / B, (R * 2) / H, 0, 1 - ((H - 56) * 1.1) / H);
        gl.drawElements(gl.TRIANGLES, zahl, gl.UNSIGNED_SHORT, 0); cv.dataset.da = "1";
      }
      marken.forEach((el, i) => {
        // Jedes Zeichen schwebt aufrecht über seinem Punkt der Bahn und atmet dabei etwas auf und ab. Tiefe heißt: vorn größer, hinten kleiner.
        const x = k[i * 2], y = k[i * 2 + 1], vorne = Math.max(0, y / BAHN) ** 9, hoch = hoehe(x, y, t, k, stoss) * 0.5 + SCHWEBT + vorne * 0.07 + 0.022 * Math.sin(t * 1.3 + i * 1.7);
        const q = FERNE / (FERNE - (y * COS * 1.5 + hoch * SIN)), vorn = (y / BAHN + 1) / 2;
        el.style.transform = `translate(${(x * q * R).toFixed(2)}px, ${((y * SIN - hoch * COS) * q * R).toFixed(2)}px) rotateY(${(x * -26).toFixed(1)}deg) scale(${((0.68 + vorn * 0.36 + vorne * 0.26) * Math.min(1, R / 140)).toFixed(3)})`;
        el.style.zIndex = String(10 + Math.round(y * 10));
      });
      h.dataset.da = "1";
    };
    const lauf = (jetzt: number) => { uhr = requestAnimationFrame(lauf); 
      const d = Math.max(0, Math.min((jetzt - vorher) / 1000, 0.05)); seit += Math.max(0, Math.min(jetzt - vorher, 250)); vorher = jetzt; t += d; stoss += d;
      if (document.hidden) return;
      if (seit > TAKT) weiter(ziel + 1);
      // Feder: schnell herum, ein Hauch darüber hinaus, dann ruhig. In kleinen Schritten, damit sie auch bei wenig Bildern gleich aussieht.
      for (let j = 0; j < 4; j++) { tempo += ((ziel - stelle) * 150 - tempo * 17.5) * (d / 4); stelle += tempo * (d / 4); }
      if (wartet && Math.abs(ziel - stelle) < 0.06) { wartet = false; stoss = 0; }
      malen();
    };
    mass(); bereit(); malen();
    const groesse = new ResizeObserver(() => { mass(); malen(); }); groesse.observe(h);
    const blick = nahe(h, (da) => { cancelAnimationFrame(uhr); uhr = 0; if (da && !ruhig) { vorher = performance.now(); uhr = requestAnimationFrame(lauf); } }, "60px");
    // Tippen: auf dem kürzeren Weg nach vorn holen.
    const tippen = (e: Event) => { const i = marken.indexOf((e.target as Element).closest<HTMLElement>("[data-ki]")!); if (i < 0) return; const v = (((i - ziel) % N) + N) % N; weiter(ziel + (v > N / 2 ? v - N : v)); if (ruhig) { stelle = ziel; malen(); } };
    h.addEventListener("click", tippen);
    const weg = (e: Event) => { e.preventDefault(); delete cv.dataset.da; }, wieder = () => { bereit(); malen(); };
    cv.addEventListener("webglcontextlost", weg); cv.addEventListener("webglcontextrestored", wieder);
    return () => { cancelAnimationFrame(uhr); groesse.disconnect(); blick(); h.removeEventListener("click", tippen); cv.removeEventListener("webglcontextlost", weg); cv.removeEventListener("webglcontextrestored", wieder); };
  }, []);
  return (
    <div ref={huelle} className={s.orbit}>
      <div className={s.tuch}>
        <u /><canvas ref={flaeche} />
        <span>{KI.map(([id, , farbe]) => <i key={id} data-ki style={{ color: farbe }}><BrandLogo id={id} size={30} /></i>)}</span>
      </div>
      <p className={s.sag}>
        {ANTWORTE[lang] ?? ANTWORTE.de}
        <b data-wort>{KI.map(([id, name], i) => <em key={id} data-an={i ? undefined : ""}>{[...name].map((z, j) => <span key={j} style={{ "--b": j } as CSSProperties}>{z}</span>)}</em>)}</b>
      </p>
    </div>
  );
}
