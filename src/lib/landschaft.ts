import { DACH_PUNKTE_AT, DACH_PUNKTE_CH, DACH_PUNKTE_DE } from "./dachPunkte";
import { S_H, S_PATH, S_W } from "./brand-s";

/**
 * Landschaft aus Punkten für /unternehmen (Heimat.tsx; Stefan, 31.12.2026: „mach das außergewöhnlich“).
 * Dieselben Punkte liegen erst als Karte von Deutschland, Österreich und der Schweiz im Raum, werden dann zur Jahreszahl 2027 und zum S und wieder zur Karte. Aus Bayern laufen Wellen durch die Punkte, Bögen fliegen zu den Städten.
 * Alles auf der Grafikkarte: je Punkt drei feste Orte, dazwischen wird im Schattierer gemischt. Kein Kartendienst, nichts zu laden.
 */
const VERT = `#version 300 es
precision highp float;
layout(location=0) in vec2 karte; layout(location=1) in vec3 zahl; layout(location=2) in vec3 marke; layout(location=3) in vec2 zufall;
uniform vec2 res, mitte, fokus; uniform float dpr, t, gross, von, nach, m; uniform vec3 dreh; uniform vec3 maus; uniform vec4 puls[10];
out float blau; out float tiefe; out float px;
vec3 ort(float k){ return k < .5 ? vec3(karte, 0.) : k < 1.5 ? zahl : marke; }
vec3 dreher(vec3 p){
  float c = cos(dreh.x), s = sin(dreh.x); p.xy = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
  c = cos(dreh.y); s = sin(dreh.y); p.yz = vec2(c*p.y + s*p.z, -s*p.y + c*p.z);
  c = cos(dreh.z); s = sin(dreh.z); p.xz = vec2(c*p.x + s*p.z, -s*p.x + c*p.z); return p;
}
vec2 bild(vec3 p, out float w){ vec3 q = dreher(p - vec3(fokus, 0.)); w = 3.2/(3.2 - q.z); return mitte + vec2(q.x, -q.y)*gross*w; }
void main(){
  float v = clamp((m - zufall.x*.42)/.58, 0., 1.), e = v*v*v*(v*(v*6. - 15.) + 10.), flug = sin(3.14159*e);
  vec3 a = ort(von), b = ort(nach), p = mix(a, b, e);
  float land = mix(von < .5 ? 1. : 0., nach < .5 ? 1. : 0., e), h = 0., f = 0.;
  if (land > 0.) for (int i = 0; i < 10; i++) { if (puls[i].z <= 0. || puls[i].w <= 0.) continue; float r = distance(p.xy, puls[i].xy), z = (r - puls[i].z*.62)/(.075 + .05*puls[i].z), g = exp(-z*z)*exp(-puls[i].z*.75)*puls[i].w; h += g; f += g; }
  h = h*.17*land + .012*sin(p.x*5. + p.y*3.5 - t*.9)*land;
  p.z += h + flug*(.18 + .5*zufall.y);
  p.xy += flug*vec2(sin(zufall.y*6.28 + p.y*3.), cos(zufall.x*6.28 + p.x*3.))*.16;
  p.z += (1. - land)*.035*sin(p.x*4. + p.y*1.5 - t*1.6);
  float w; vec2 o = bild(p, w); float nah = exp(-dot(o - maus.xy, o - maus.xy)/7200.)*maus.z; p.z += nah*.1; o = bild(p, w);
  blau = clamp(f*1.5 + nah*.8 + (1. - land)*.92 + flug*.35, 0., 1.); tiefe = clamp((w - .72)/.5, 0., 1.);
  px = max(1.5, mix(.0121, .0138, land)*gross*w*(1. + .8*f + .5*nah))*dpr;
  gl_Position = vec4(o/res*vec2(2., -2.) + vec2(-1., 1.), 0., 1.); gl_PointSize = px + 1.5;
}`;
const FRAG = `#version 300 es
precision highp float; in float blau; in float tiefe; in float px; out vec4 aus;
void main(){ float d = length(gl_PointCoord - .5)*(px + 1.5), a = clamp(px*.5 - d + .5, 0., 1.); if (a <= 0.) discard;
  vec3 c = mix(mix(vec3(.80, .845, .915), vec3(.60, .71, .87), tiefe), mix(vec3(.36, .64, .98), vec3(.03, .44, .90), tiefe), blau); aus = vec4(c, 1.)*a; }`;
const BOGEN = `#version 300 es
precision highp float; layout(location=0) in vec4 weg; layout(location=1) in vec2 lage;
uniform vec2 res, mitte, fokus; uniform float dpr, t, gross, an, dauer; uniform vec3 dreh; out float a; out float px;
vec3 dreher(vec3 p){
  float c = cos(dreh.x), s = sin(dreh.x); p.xy = vec2(c*p.x - s*p.y, s*p.x + c*p.y);
  c = cos(dreh.y); s = sin(dreh.y); p.yz = vec2(c*p.y + s*p.z, -s*p.y + c*p.z);
  c = cos(dreh.z); s = sin(dreh.z); p.xz = vec2(c*p.x + s*p.z, -s*p.x + c*p.z); return p;
}
void main(){
  float s = lage.x, l = distance(weg.xy, weg.zw), kopf = mod(t - lage.y, dauer)/dauer*1.7; vec3 p = vec3(mix(weg.xy, weg.zw, s), 4.*s*(1. - s)*(.12 + l*.34));
  vec3 q = dreher(p - vec3(fokus, 0.)); float w = 3.2/(3.2 - q.z); vec2 o = mitte + vec2(q.x, -q.y)*gross*w;
  float hinten = kopf - s; a = an*(.13 + (hinten < 0. ? 0. : exp(-hinten*5.5))*step(0., hinten)*.95); if (t < lage.y) a = 0.;
  px = (hinten > 0. && hinten < .02 ? 5. : 2.1)*dpr*w; gl_Position = vec4(o/res*vec2(2., -2.) + vec2(-1., 1.), 0., 1.); gl_PointSize = px + 1.5;
}`;
const BOGENF = `#version 300 es
precision highp float; in float a; in float px; out vec4 aus; void main(){ float d = length(gl_PointCoord - .5)*(px + 1.5), k = clamp(px*.5 - d + .5, 0., 1.)*a; if (k <= 0.) discard; aus = vec4(vec3(.04, .45, .91), 1.)*k; }`;

export type Blick = { fokus: [number, number]; gross: number; mitte: [number, number]; dreh: [number, number, number] };
const auf = (x: number, y: number): [number, number] => [(x - 200) / 250, (249 - y) / 250];
export const BAYERN = auf(222, 340), FRANKFURT = auf(99.9, 267.2);
export const STAEDTE: [string, [number, number]][] = ([["Berlin", 267.2, 137.1], ["Hamburg", 146.7, 81.4], ["Köln", 39, 222.4], ["Wien", 372.4, 369.8], ["Zürich", 95, 415.2], ["Frankfurt", 99.9, 267.2]] as const).map(([n, x, y]) => [n, auf(x, y)]);
const JE = 130, DAUER = 4.4;

/** Punkte gleichmäßig in eine gemalte Form legen (Zahl oder Zeichen), genau `n` Stück. */
function fuellen(n: number, w: number, h: number, malen: (x: CanvasRenderingContext2D) => void, breite: number) {
  w = Math.round(w); h = Math.round(h);
  const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d", { willReadFrequently: true })!; malen(x);
  const d = x.getImageData(0, 0, w, h).data; let a = 2, b = 40, best: [number, number][] = [];
  for (let k = 0; k < 18; k++) { // Abstand suchen, bei dem gerade mindestens n Punkte hineinpassen
    const g = (a + b) / 2, z = g * 0.866, l: [number, number][] = [];
    for (let j = 0, y = g / 2; y < h; y += z, j++) for (let u = (j % 2 ? g : g / 2); u < w; u += g) if (d[(Math.floor(y) * w + Math.floor(u)) * 4 + 3] > 127) l.push([u, y]);
    if (l.length >= n) { a = g; best = l; } else b = g;
  }
  const s = breite / w, aus: [number, number, number][] = best.map(([u, y]) => [(u - w / 2) * s, (h / 2 - y) * s, 0]);
  while (aus.length > n) aus.splice(Math.floor(Math.random() * aus.length), 1);
  while (aus.length < n) aus.push([...aus[Math.floor(Math.random() * aus.length)]] as [number, number, number]);
  return aus;
}

export class Landschaft {
  private prog: WebGLProgram; private bogen: WebGLProgram; private u: Record<string, WebGLUniformLocation | null> = {}; private v: Record<string, WebGLUniformLocation | null> = {};
  private feld: WebGLVertexArrayObject; private linien: WebGLVertexArrayObject; private n: number; private puffer: WebGLBuffer[] = [];
  private constructor(readonly gl: WebGL2RenderingContext, schrift: string) {
    const bau = (a: string, b: string) => { const p = gl.createProgram()!; for (const [k, q] of [[gl.VERTEX_SHADER, a], [gl.FRAGMENT_SHADER, b]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, q); gl.compileShader(s); gl.attachShader(p, s); } gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "Landschaft"); return p; };
    this.prog = bau(VERT, FRAG); this.bogen = bau(BOGEN, BOGENF);
    for (const k of ["res", "mitte", "fokus", "dpr", "t", "gross", "von", "nach", "m", "dreh", "maus", "puls"]) this.u[k] = gl.getUniformLocation(this.prog, k);
    for (const k of ["res", "mitte", "fokus", "dpr", "t", "gross", "an", "dauer", "dreh"]) this.v[k] = gl.getUniformLocation(this.bogen, k);
    const karte: [number, number][] = []; for (const l of [DACH_PUNKTE_DE, DACH_PUNKTE_AT, DACH_PUNKTE_CH]) for (let i = 0; i < l.length; i += 2) karte.push(auf(l[i], l[i + 1]));
    const n = (this.n = karte.length), nachX = <T extends number[]>(l: T[]) => l.map((p, i) => [p[0] + p[1] * 0.12, i] as const).sort((a, b) => a[0] - b[0]).map(([, i]) => l[i]);
    const zahl = nachX(fuellen(n, 1200, 420, (x) => { x.font = `560 440px ${schrift}`; x.textAlign = "center"; x.textBaseline = "middle"; if ("letterSpacing" in x) x.letterSpacing = "-26px"; x.fillText("2027", 587, 226); }, 2));
    const marke = nachX(fuellen(n, S_W, S_H, (x) => x.fill(new Path2D(S_PATH)), S_W / S_H * 1.5)), ort = nachX(karte);
    const daten = new Float32Array(n * 10); ort.forEach((p, i) => { daten.set([p[0], p[1], zahl[i][0], zahl[i][1], 0, marke[i][0], marke[i][1], 0, Math.random() * 0.45 + 0.55 * (i / n), Math.random()], i * 10); });
    this.feld = gl.createVertexArray()!; gl.bindVertexArray(this.feld); this.lege(daten); [[0, 2, 0], [1, 3, 2], [2, 3, 5], [3, 2, 8]].forEach(([k, g, o]) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, g, gl.FLOAT, false, 40, o * 4); });
    // Bögen: erst von Bayern hinaus, dann aus allen Städten nach Frankfurt
    const wege = [...STAEDTE.map(([, z]) => [BAYERN, z]), ...[...STAEDTE.filter(([k]) => k !== "Frankfurt").map(([, z]) => z), BAYERN].map((z) => [z, FRANKFURT])], l = new Float32Array(wege.length * JE * 6);
    wege.forEach(([a, b], i) => { for (let k = 0; k < JE; k++) l.set([a[0], a[1], b[0], b[1], k / (JE - 1), (i % STAEDTE.length) * 0.62], (i * JE + k) * 6); });
    this.linien = gl.createVertexArray()!; gl.bindVertexArray(this.linien); this.lege(l); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 24, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 24, 16);
    gl.bindVertexArray(null); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  private lege(d: Float32Array) { const b = this.gl.createBuffer()!; this.puffer.push(b); this.gl.bindBuffer(this.gl.ARRAY_BUFFER, b); this.gl.bufferData(this.gl.ARRAY_BUFFER, d, this.gl.STATIC_DRAW); }
  static auf(c: HTMLCanvasElement, schrift: string) { try { const gl = c.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" }); return gl ? new Landschaft(gl, schrift) : null; } catch { return null; } }
  /** Wie viele Bögen von Weg i bis zur Zeit t schon angekommen sind. */
  static ankunft(i: number, t: number) { return Math.max(0, Math.floor((t - i * 0.62 - DAUER / 1.7) / DAUER + 1)); }
  malen(z: { w: number; h: number; dpr: number; t: number; blick: Blick; von: number; nach: number; m: number; maus: [number, number, number]; puls: number[]; hinaus: number; herein: number; zeitHinaus: number; zeitHerein: number }) {
    const { gl } = this; gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    const gleich = (u: Record<string, WebGLUniformLocation | null>) => { gl.uniform2f(u.res, z.w, z.h); gl.uniform2f(u.mitte, ...z.blick.mitte); gl.uniform2f(u.fokus, ...z.blick.fokus); gl.uniform1f(u.dpr, z.dpr); gl.uniform1f(u.gross, z.blick.gross); gl.uniform3f(u.dreh, ...z.blick.dreh); };
    gl.useProgram(this.prog); gleich(this.u); gl.uniform1f(this.u.t, z.t); gl.uniform1f(this.u.von, z.von); gl.uniform1f(this.u.nach, z.nach); gl.uniform1f(this.u.m, z.m); gl.uniform3f(this.u.maus, ...z.maus); gl.uniform4fv(this.u.puls, z.puls);
    gl.bindVertexArray(this.feld); gl.drawArrays(gl.POINTS, 0, this.n);
    if (z.hinaus > 0.01 || z.herein > 0.01) { gl.useProgram(this.bogen); gleich(this.v); gl.uniform1f(this.v.dauer, DAUER); gl.bindVertexArray(this.linien); const k = STAEDTE.length * JE; if (z.hinaus > 0.01) { gl.uniform1f(this.v.an, z.hinaus); gl.uniform1f(this.v.t, z.zeitHinaus); gl.drawArrays(gl.POINTS, 0, k); } if (z.herein > 0.01) { gl.uniform1f(this.v.an, z.herein); gl.uniform1f(this.v.t, z.zeitHerein); gl.drawArrays(gl.POINTS, k, k); } }
    gl.bindVertexArray(null);
  }
  weg() { for (const b of this.puffer) this.gl.deleteBuffer(b); this.gl.deleteProgram(this.prog); this.gl.deleteProgram(this.bogen); this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
/** Wo ein Ort der Karte auf der Fläche steht (gleiche Rechnung wie im Schattierer), Höhe z dazu. */
export function lage([x, y]: [number, number], z: number, b: Blick): [number, number] {
  let p = [x - b.fokus[0], y - b.fokus[1], z]; const d = (a: number, i: number, k: number, s: number) => { const c = Math.cos(a), q = Math.sin(a) * s, n = [...p]; n[i] = c * p[i] + q * p[k]; n[k] = -q * p[i] + c * p[k]; p = n; };
  d(b.dreh[0], 0, 1, -1); d(b.dreh[1], 1, 2, 1); d(b.dreh[2], 0, 2, 1); const w = 3.2 / (3.2 - p[2]); return [b.mitte[0] + p[0] * b.gross * w, b.mitte[1] - p[1] * b.gross * w];
}
