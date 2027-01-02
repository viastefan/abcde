/**
 * Der Farbgrund der ganzen Website: große, weiche Farbflächen mit Korn in den Übergängen (Stefans Vorlage vom 31.12.2026, 22 Uhr; um 23:43: „statt den Wellen diesen Effekt, immer ab jetzt überall"). Er ersetzt alle gemalten Wellen und Bahnen.
 * Alle Stellen einer Seite teilen sich eine Grafikfläche; gerechnet wird nur, was gerade zu sehen ist. Die Bewegung ist nach 15 Sekunden genau wieder am Anfang.
 * Lebendig: Korn.tsx und die Spots (components/neu/spots). Als Bild: /media/neu/korn, gerendert aus KORN mit scripts/neu/korn.cjs.
 */
export type Farben = { c: [string, string, string, string]; /** Richtung, Dichte, Lage */ r?: number; k?: number; s?: number; korn?: number; /** Der Verlauf pendelt um diesen Augenblick (0 bis 15) und höchstens so weit davon weg. So bleibt das tiefe Blau mit dem starken Korn immer im Bild (Stefan, 31.12.2026: „der geile neue"). */ um?: [number, number] };

/** Die Paletten. Je Fläche genau eine Farbe, von hell bis dunkel: meistens Blau. `orbit`, `rosa`, `himmel`, `leiste` und `zart` sind für dunkle Schrift. */
export const KORN = {
  blau: { c: ["#00a6ff", "#0c8bff", "#0a1f8f", "#6ea8ea"], r: 0.35, k: 2.1, s: 0.4, korn: 0.62, um: [0.7, 1.3] },
  kasten: { c: ["#58b2ff", "#2f86f9", "#2450cf", "#7cb0ff"], r: 5.2, k: 2.1, s: 2.4, korn: 0.62, um: [11.6, 1.2] },
  tief: { c: ["#3485f3", "#2776ec", "#2046c2", "#4c8af3"], r: 1.1, k: 2.2, s: 2.2, korn: 0.64, um: [5.4, 2.6] },
  /** Ultra: dasselbe Blau mit einem Schimmer Rosa (Stefan, 02.01.2027). */
  ultra: { c: ["#3f7cf3", "#5a7af1", "#2b45c4", "#cf8fdd"], r: 1.1, k: 1.9, s: 1.3, korn: 0.64, um: [4.6, 1.2] },
  /** Nellos Tuch: Eisblau, Himmelblau und die blaue Falte, für dunkle Schrift (Stefan, 01.01.2027: „das von dem Orbit hernehmen"). */
  orbit: { c: ["#bfe0ff", "#86c0ff", "#4478f2", "#f0f7ff"], r: 1.2, k: 2.0, s: 1.4, korn: 0.6, um: [5.4, 1.9] },
  himmel: { c: ["#cfe3fd", "#e8f2ff", "#a5ccfa", "#fbfdff"], r: 1.2, k: 2.4, s: 1.4, korn: 0.62 },
  leiste: { c: ["#d3e4fd", "#eaf2ff", "#8fbdf8", "#f6faff"], r: 1.4, k: 2.2, s: 0.9, korn: 0.6 },
  zart: { c: ["#c8defc", "#e2eefe", "#93c0f8", "#f3f8ff"], r: 0.5, k: 2.2, s: 2.6, korn: 0.6 },
  /** Dasselbe Tuch mit einem Hauch Rosa. */
  rosa: { c: ["#e3e9fd", "#cfdcfd", "#94aff6", "#fbeaf3"], r: 3.6, k: 2.0, s: 1.6, korn: 0.6, um: [5.4, 1.9] },
} satisfies Record<string, Farben>;
/** Das mittlere Blau aus Nellos Tuch, in anderer Lage, für weiße Schrift. */
export const tief = (r: number, s: number, mitte: number, weit: number): Farben => ({ ...KORN.tief, r, s, um: [mitte, weit] });
/** Das helle Tuch in anderer Lage. */
export const orbit = (r: number, s: number, mitte: number, weit: number): Farben => ({ ...KORN.orbit, r, s, um: [mitte, weit] });
/** Dasselbe Blau in anderer Lage, damit nebeneinander nicht zweimal dasselbe Bild steht. */
export const blau = (r: number, s: number, mitte: number, weit: number): Farben => ({ ...KORN.blau, r, s, um: [mitte, weit] });
const FRAG = `#version 300 es
precision highp float; uniform vec2 g; uniform float t, a, r, k, s, korn; uniform vec3 c[4]; out vec4 o;
float h(vec2 p, float z){ uvec3 v = uvec3(uint(p.x), uint(p.y), uint(z)); v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; return float(v.x >> 8u)/16777215.; }
void main(){
  vec2 p = (gl_FragCoord.xy - .5*g)/min(g.x, g.y)*.9; // a: Lage im Lauf, 2 Pi sind 15 Sekunden
  vec2 w = p + .20*vec2(sin(2.3*p.y + a + s), cos(1.9*p.x - a + s*2.1)) + .06*vec2(cos(4.1*p.y - 2.*a), sin(3.7*p.x + a));
  float rau = h(gl_FragCoord.xy, floor(t*12.) + 7.) - .5;
  float f = .5 + .5*sin(dot(w, vec2(cos(r), sin(r)))*k + s + .5*sin(a) + .9*sin(w.x*1.4 - w.y*1.2 + s));
  float q = .5 + .5*sin(dot(w, vec2(-sin(r), cos(r)))*k*.8 + s*1.7 - .6*cos(a) + .8*sin(w.y*1.6 + a));
  f += rau*korn*(3.2*f*(1. - f) + .10); q += rau*korn*(3.2*q*(1. - q) + .06);
  vec3 m = mix(c[0], c[1], smoothstep(.16, .60, f)); m = mix(m, c[2], smoothstep(.58, .96, f)*.95); m = mix(m, c[3], smoothstep(.62, 1.02, q)*.9);
  o = vec4(m + rau*.035, 1.);
}`;
let flaeche: HTMLCanvasElement | null = null, gl: WebGL2RenderingContext | null = null, ort: Record<string, WebGLUniformLocation | null> = {}, tot = false;
function bereit() {
  if (tot) return null;
  if (gl && !gl.isContextLost()) return gl;
  if (!flaeche) { flaeche = document.createElement("canvas"); flaeche.addEventListener("webglcontextlost", (e) => { e.preventDefault(); gl = null; }); }
  const x = flaeche.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true }); if (!x) { tot = true; return null; }
  const teil = (art: number, text: string) => { const y = x.createShader(art)!; x.shaderSource(y, text); x.compileShader(y); return y; }, pr = x.createProgram()!;
  x.attachShader(pr, teil(x.VERTEX_SHADER, "#version 300 es\nin vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }")); x.attachShader(pr, teil(x.FRAGMENT_SHADER, FRAG)); x.linkProgram(pr);
  if (!x.getProgramParameter(pr, x.LINK_STATUS)) { tot = true; return null; }
  x.useProgram(pr); x.bindBuffer(x.ARRAY_BUFFER, x.createBuffer()); x.bufferData(x.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), x.STATIC_DRAW);
  const a = x.getAttribLocation(pr, "a"); x.enableVertexAttribArray(a); x.vertexAttribPointer(a, 2, x.FLOAT, false, 0, 0);
  ort = Object.fromEntries(["g", "t", "a", "r", "k", "s", "korn", "c[0]"].map((n) => [n, x.getUniformLocation(pr, n)]));
  return (gl = x);
}
const zahl = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** Malt den Grund in eine Fläche. Gibt falsch zurück, wenn es kein WebGL gibt. */
export function grund(ziel: HTMLCanvasElement, f: Farben, t: number): boolean {
  const x = bereit(), ctx = ziel.getContext("2d"); if (!x || !ctx || !flaeche) return false;
  const b = ziel.width, h = ziel.height; if (!b || !h) return true;
  if (flaeche.width < b || flaeche.height < h) { flaeche.width = Math.max(flaeche.width, b); flaeche.height = Math.max(flaeche.height, h); }
  x.viewport(0, 0, b, h); x.uniform2f(ort.g, b, h); x.uniform1f(ort.t, t); x.uniform1f(ort.a, (f.um ? f.um[0] + f.um[1] * Math.sin((t / 7.5) * Math.PI) : t) * 0.41888); x.uniform1f(ort.r, f.r ?? 0.4); x.uniform1f(ort.k, f.k ?? 2.4); x.uniform1f(ort.s, f.s ?? 0); x.uniform1f(ort.korn, f.korn ?? 0.5);
  x.uniform3fv(ort["c[0]"], new Float32Array(f.c.flatMap(zahl))); x.drawArrays(x.TRIANGLES, 0, 3);
  ctx.drawImage(flaeche, 0, flaeche.height - h, b, h, 0, 0, b, h);
  return true;
}
