"use client";

import { useEffect, useRef } from "react";
import s from "./orbit.module.css";

/**
 * „Eigene KI? Optional.": Nellos blaue Seide liegt flach im Raum, die Zeichen der KI-Dienste liegen darauf (Stefan, 31.12.2026: „der Orbit soll so flach liegen, dass die Logos praktisch drauf liegen, 3D").
 * Die Höhe des Stoffs wird zweimal gerechnet, hier und im Shader, mit derselben Formel: so sinken die Marken wirklich ein, kippen mit der Welle und wandern langsam im Kreis.
 * Ohne WebGL bleibt eine gemalte Ellipse stehen, bei „weniger Bewegung" ein Standbild.
 */
const KI = ["/connectors/claude-glyph.png", "/connectors/chatgpt.svg", "/connectors/gemini.svg", "/connectors/meta.svg"];
const NEIGUNG = 0.55, SIN = Math.sin(NEIGUNG), COS = Math.cos(NEIGUNG), FERNE = 4.4, BAHN = 0.6, MARKE = 0.2;

const HOEHE = `
float hoehe(vec2 p){
  float r = length(p), rand = .5 + .3*r*r;
  float h = (.062*sin(2.7*p.x + 1.5*p.y - t*.95) + .05*sin(-1.8*p.x + 3.2*p.y + t*.72 + 1.2) + .03*sin(5.2*p.x - 2.6*p.y + t*1.3) + .012*sin(9.*p.x + 3.*p.y - t*1.1))*rand;
  for (int i = 0; i < 4; i++) { vec2 d = p - k[i]; h -= .05*exp(-dot(d, d)/.05); }
  return h;
}`;
const VERT = `#version 300 es
precision highp float;
in vec2 a; uniform float t; uniform vec2 k[4]; uniform vec4 bild; // Radius und Mitte in Clip-Einheiten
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
in vec2 p; in vec3 n; in float tief; uniform float t; uniform vec2 k[4]; out vec4 f;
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
  for (int i = 0; i < 4; i++) { vec2 d = (p - k[i] - vec2(.035, .03)); sch = max(sch, 1. - smoothstep(${(MARKE * 0.8).toFixed(3)}, ${(MARKE * 1.75).toFixed(3)}, length(d))); }
  c = mix(c, c*vec3(.18, .28, .62), sch*sch*.72);
  float a = .97; f = vec4(c*a, a);
}`;

/** Dieselbe Höhe wie im Shader. */
function hoehe(x: number, y: number, t: number, k: Float32Array) {
  const rand = 0.5 + 0.3 * (x * x + y * y);
  let h = (0.062 * Math.sin(2.7 * x + 1.5 * y - t * 0.95) + 0.05 * Math.sin(-1.8 * x + 3.2 * y + t * 0.72 + 1.2) + 0.03 * Math.sin(5.2 * x - 2.6 * y + t * 1.3) + 0.012 * Math.sin(9 * x + 3 * y - t * 1.1)) * rand;
  for (let i = 0; i < 4; i++) { const dx = x - k[i * 2], dy = y - k[i * 2 + 1]; h -= 0.05 * Math.exp(-(dx * dx + dy * dy) / 0.05); }
  return h;
}

export default function KiOrbit() {
  const huelle = useRef<HTMLDivElement>(null), flaeche = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const h = huelle.current!, cv = flaeche.current!, marken = [...h.querySelectorAll<HTMLElement>("[data-ki]")];
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)").matches, k = new Float32Array(8);
    let gl: WebGL2RenderingContext | null = null, ort: Record<string, WebGLUniformLocation | null> = {}, zahl = 0, B = 0, H = 0, R = 0, uhr = 0, t = 2.4, vorher = 0;

    const mass = () => {
      B = h.clientWidth; H = h.clientHeight; R = Math.min(B * 0.45, 176);
      const d = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(B * d); cv.height = Math.round(H * d);
      h.style.setProperty("--marke", `${(R * MARKE * 2).toFixed(1)}px`);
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
      ort = { t: g.getUniformLocation(pr, "t"), k: g.getUniformLocation(pr, "k[0]"), bild: g.getUniformLocation(pr, "bild") };
      g.enable(g.DEPTH_TEST); g.enable(g.BLEND); g.blendFunc(g.ONE, g.ONE_MINUS_SRC_ALPHA);
    };
    const malen = () => {
      for (let i = 0; i < 4; i++) { const w = t * 0.16 + (i * Math.PI) / 2 + 0.5; k[i * 2] = Math.cos(w) * BAHN; k[i * 2 + 1] = Math.sin(w) * BAHN; }
      if (gl && !gl.isContextLost()) {
        gl.viewport(0, 0, cv.width, cv.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        gl.uniform1f(ort.t, t); gl.uniform2fv(ort.k, k); gl.uniform4f(ort.bild, (R * 2) / B, (R * 2) / H, 0, 0);
        gl.drawElements(gl.TRIANGLES, zahl, gl.UNSIGNED_SHORT, 0); cv.dataset.da = "1";
      }
      marken.forEach((el, i) => {
        // Die Marke liegt in der Tangentialebene des Stoffs: Ort und Neigung aus der Höhe rund um ihren Rand.
        const x = k[i * 2], y = k[i * 2 + 1], e = MARKE, hx = (hoehe(x + e, y, t, k) - hoehe(x - e, y, t, k)) / (2 * e), hy = (hoehe(x, y + e, t, k) - hoehe(x, y - e, t, k)) / (2 * e);
        const mitte = Math.max(hoehe(x, y, t, k), (hoehe(x + e, y, t, k) + hoehe(x - e, y, t, k) + hoehe(x, y + e, t, k) + hoehe(x, y - e, t, k)) / 4 - 0.012);
        const q = FERNE / (FERNE - (y * COS + mitte * SIN));
        el.style.transform = `translate(${(x * q * R).toFixed(2)}px, ${((y * SIN - mitte * COS) * q * R).toFixed(2)}px)`;
        el.style.setProperty("--lage", `matrix(${q.toFixed(4)}, ${(-hx * COS * q).toFixed(4)}, 0, ${((SIN - hy * COS) * q).toFixed(4)}, 0, 0)`);
        el.style.zIndex = String(10 + Math.round(y * 10));
      });
      h.dataset.da = "1";
    };
    const lauf = (jetzt: number) => { uhr = requestAnimationFrame(lauf); t += Math.min((jetzt - vorher) / 1000, 0.05); vorher = jetzt; if (!document.hidden) malen(); };
    mass(); bereit(); malen();
    const groesse = new ResizeObserver(() => { mass(); malen(); }); groesse.observe(h);
    const blick = new IntersectionObserver(([e]) => { cancelAnimationFrame(uhr); uhr = 0; if (e.isIntersecting && !ruhig) { vorher = performance.now(); uhr = requestAnimationFrame(lauf); } }, { rootMargin: "60px" }); blick.observe(h);
    const weg = (e: Event) => { e.preventDefault(); delete cv.dataset.da; }, wieder = () => { bereit(); malen(); };
    cv.addEventListener("webglcontextlost", weg); cv.addEventListener("webglcontextrestored", wieder);
    return () => { cancelAnimationFrame(uhr); groesse.disconnect(); blick.disconnect(); cv.removeEventListener("webglcontextlost", weg); cv.removeEventListener("webglcontextrestored", wieder); };
  }, []);
  /* eslint-disable @next/next/no-img-element */
  return (
    <div ref={huelle} className={s.orbit}>
      <u /><canvas ref={flaeche} />
      <span>{KI.map((src) => <i key={src} data-ki><s /><s /><s /><em><img src={src} alt="" /></em></i>)}</span>
    </div>
  );
}
