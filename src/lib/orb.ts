/**
 * Nellos Kugel: flüssiges Glas mit Licht darin (Stefan, 26.12.2026, 22:25: „nimm statt Aven mit Gitter diese Orb"). Der Aufbau folgt
 * „Voice Orb" aus beUI von Saurabh (MIT-Lizenz, beui.dev); Farbton, Glanz und Tonkurve sind hier selbst geschrieben. Dieselbe Rechnung
 * steht in ios/Stundello/Design/NelloOrb.swift und android ui/components/NelloOrb.kt: Änderungen immer an allen drei Stellen.
 *
 * Browser erlauben nur etwa 16 WebGL-Flächen je Seite, Nello steht oft öfter da. Darum zeichnet EINE unsichtbare Fläche alle Kugeln
 * nacheinander, jede kopiert ihr Bild auf ihre eigene kleine Leinwand.
 */
export type OrbMode = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";
export type Rgb = [number, number, number];
/** Weißes Glas, ein Hauch Sand, ein Hauch Blau, der Ton des Randes (Stefan, 26.12.2026, 22:54: „weiß, minimal Sand und Blau"). */
export const ORB_COLORS: Record<"dark" | "light", string[]> = { dark: ["#fbfcfe", "#f5e3bf", "#8fc4fc", "#8fc4fc"], light: ["#ffffff", "#f6e4bf", "#86bffb", "#86bffb"] };

const FLOW: Record<OrbMode, number> = { idle: 0.25, listening: 0.45, thinking: 0.5, searching: 0.9, creating: 0.35, speaking: 0.9 };
const MODES: OrbMode[] = ["idle", "listening", "thinking", "searching", "creating", "speaking"];
/** Sekunden für einmal „erstellen": aufwickeln, halten, zerfließen. */
const BUILD = 4.6;

/** Laufende Werte einer Kugel: Zustände gehen weich ineinander über, nichts springt. */
export class OrbSim {
  time = 0; clock = 2; flow = 7; rin = 0.3; rout = 0.3; spin = 1; build = 0.3; level = 0.15; kick = 0;
  /** 0 Kugel, 1 Haken: dasselbe Glas zieht sich zum Haken zusammen (Stefan, 26.12.2026, 23:01), nie ein Kreis drumherum. */
  morph = 0;
  get soft() { const x = this.morph; return x * x * x * (x * (x * 6 - 15) + 10); }
  private speed: number;
  w: number[];
  constructor(mode: OrbMode) { this.speed = FLOW[mode]; this.w = MODES.map((m) => Number(m === mode)); }
  /** Standbild bei „Bewegung reduzieren": zeigt trotzdem, was Nello gerade tut. */
  still(mode: OrbMode, done = false) { this.w = MODES.map((m) => Number(m === mode)); this.morph = Number(done); }
  step(dt: number, mode: OrbMode, level?: number, done = false) {
    this.morph = Math.min(1, Math.max(0, this.morph + (done ? dt : -dt) / 0.72));
    const ease = 1 - Math.exp(-dt * 2.5);
    this.time += dt; this.clock += dt;
    this.speed += (FLOW[mode] - this.speed) * ease;
    if (mode === "creating" && this.w[4] < 0.02) this.build = 0;
    this.w = this.w.map((v, i) => v + (Number(MODES[i] === mode) - v) * ease);
    this.flow += this.speed * dt;
    this.build = (this.build + dt / BUILD) % 1;
    this.spin = (this.spin + 0.8 * dt) % (Math.PI * 2);
    const ms = this.clock * 1000, wobble = Math.abs(Math.sin(ms / 140) * Math.sin(ms / 53 + 1)), breath = 0.08 * (0.5 + 0.5 * Math.sin(ms / 900));
    const goal = level || (mode === "speaking" ? 0.2 + 0.8 * wobble : mode === "listening" ? 0.1 + 0.35 * wobble : breath);
    this.level += (goal - this.level) * (1 - Math.exp(-dt * 11));
    this.kick *= Math.exp(-dt * 4);
    this.rin = (this.rin + (0.4 + 0.5 * this.level) * dt) % 1;
    this.rout = (this.rout + (0.4 + 0.8 * this.level) * dt) % 1;
  }
}

/** Gleicher Text in GLSL, Metal und AGSL; nur Kopf und Namen der Typen unterscheiden sich. */
export const ORB_BODY = `
float hash(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float noise(vec3 p) {
  vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1.0, 0.0, 0.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 0.0)), hash(i + vec3(1.0, 1.0, 0.0)), f.x), f.y),
             mix(mix(hash(i + vec3(0.0, 0.0, 1.0)), hash(i + vec3(1.0, 0.0, 1.0)), f.x), mix(hash(i + vec3(0.0, 1.0, 1.0)), hash(i + vec3(1.0, 1.0, 1.0)), f.x), f.y), f.z);
}
float fbm(vec3 p) {
  float v = 0.0; float a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise(p); p = p * 2.03 + vec3(1.7, 9.2, 3.4); a *= 0.5; }
  return v;
}
`;

const FRAGMENT = `
precision highp float;
uniform vec3 uC0; uniform vec3 uC1; uniform vec3 uC2; uniform vec3 uC3;
uniform float uTime; uniform float uFlow; uniform float uClock; uniform float uLevel; uniform float uIn; uniform float uOut; uniform float uSpin; uniform float uBuild; uniform float uPx; uniform float uMorph;
uniform float uW[6];
varying vec2 vUv;
const float TAU = 6.2831853;
${ORB_BODY}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float m = uMorph;
  vec2 ka = p - vec2(-0.56, -0.02); vec2 la = vec2(0.38, -0.4); ka -= la * clamp(dot(ka, la) / dot(la, la), 0.0, 1.0);
  vec2 kb = p - vec2(-0.18, -0.42); vec2 lb = vec2(0.76, 0.87); kb -= lb * clamp(dot(kb, lb) / dot(lb, lb), 0.0, 1.0);
  vec2 k = dot(ka, ka) < dot(kb, kb) ? ka : kb;
  float d = mix(r - 1.0, length(k) - 0.2, m);
  float alpha = 1.0 - smoothstep(-0.035 - 4.0 / uPx, 0.0, d);
  if (alpha <= 0.0) { gl_FragColor = vec4(0.0); return; }
  float t = clamp(1.0 + d / mix(1.0, 0.2, m), 0.0, 1.0);
  vec2 g = normalize(mix(p / max(r, 0.0001), k / max(length(k), 0.0001), m) + vec2(0.0001, 0.0));
  vec3 n = vec3(g * t, sqrt(max(0.0, 1.0 - t * t)));
  // Reines Licht (Stefan, 26.12.2026, 23:21: „viel cleaner, ohne Rand, neuartig"): Weiß geht weich in Hellblau und einen Hauch Sand über.
  // Kein Rand, kein Glanzpunkt, keine Schlieren; nur ruhige, große Verläufe, die langsam wandern.
  float drift = uFlow * 0.55 + uW[2] * uSpin;
  vec2 e = vec2(cos(drift), sin(drift));
  float one = noise(n * 1.25 + vec3(0.0, 0.0, uFlow * 0.35)) - 0.5;
  float two = noise(n * 1.1 + vec3(4.7, 1.3, uFlow * 0.28)) - 0.5;
  float blue = smoothstep(0.3, 1.16, dot(n.xy, e) * 0.5 + 0.5 + one * 0.75);
  float sand = smoothstep(0.52, 1.2, dot(n.xy, vec2(-e.y, e.x)) * 0.5 + 0.5 + two * 0.7);
  vec2 seek = vec2(0.5 * sin(uClock * 1.3), 0.42 * sin(uClock * 0.9 + 1.2));
  float band = n.y - mix(-1.5, 1.5, uBuild);
  float wave = uW[1] * (0.5 + 0.5 * sin(r * 7.0 + uIn * TAU)) + uW[5] * (0.5 + 0.5 * sin(r * 5.5 - uOut * TAU)) * (0.5 + 0.7 * uLevel)
             + uW[3] * exp(-dot(p - seek, p - seek) * 5.0) * 1.3 + uW[4] * exp(-band * band * 5.0) * 1.2;
  vec3 body = mix(uC0, vec3(0.36, 0.66, 0.97), m * 0.8);
  vec3 col = mix(body, uC1, sand * 0.62 * (1.0 - 0.6 * m));
  col = mix(col, uC2, clamp(blue * (0.8 + 0.3 * uLevel) + wave * 0.42, 0.0, 1.0) * (1.0 - 0.5 * m));
  col = mix(col, uC2, t * t * t * 0.27 * (1.0 - m));
  col = min(vec3(1.0), col + vec3(1.0) * pow(max(dot(n, normalize(vec3(-0.4, 0.62, 0.68))), 0.0), 3.0) * (0.1 + 0.12 * m));
  gl_FragColor = vec4(col * alpha, alpha);
}
`;

const rgb = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as Rgb;
type Gl = { gl: WebGLRenderingContext; canvas: HTMLCanvasElement; at: Record<string, WebGLUniformLocation | null> };
let shared: Gl | null | undefined;

function open(): Gl | null {
  const canvas = document.createElement("canvas");
  const gl = canvas.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return null;
  const make = (type: number, src: string) => { const s = gl.createShader(type)!; gl.shaderSource(s, src); gl.compileShader(s); return s; };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, make(gl.VERTEX_SHADER, "attribute vec2 p; varying vec2 vUv; void main() { vUv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }"));
  gl.attachShader(prog, make(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  const at: Gl["at"] = {};
  for (const k of ["uC0", "uC1", "uC2", "uC3", "uTime", "uFlow", "uClock", "uLevel", "uIn", "uOut", "uSpin", "uBuild", "uPx", "uMorph", "uW"]) at[k] = gl.getUniformLocation(prog, k);
  // Nimmt das System die Fläche weg (Handy im Hintergrund), beim nächsten Bild eine neue holen.
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); shared = undefined; });
  return { gl, canvas, at };
}

/** Eine Kugel auf ihre Leinwand zeichnen. `false`: kein WebGL, dann bleibt der ruhige Verlauf darunter stehen. */
export function paintOrb(to: CanvasRenderingContext2D, px: number, s: OrbSim, dark: boolean): boolean {
  if (shared === undefined) shared = open();
  if (!shared) return false;
  const { gl, canvas, at } = shared;
  // Nur wachsen: Größe ändern kostet mehr, als einen Ausschnitt zu zeichnen.
  const full = px + 4; // zwei Punkte Luft rundum, damit beim Kopieren nichts von der Nachbarkugel mitkommt
  if (canvas.width < full || canvas.height < full) canvas.width = canvas.height = full;
  gl.viewport(2, 2, px, px);
  gl.enable(gl.SCISSOR_TEST);
  gl.scissor(0, 0, full, full);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  ORB_COLORS[dark ? "dark" : "light"].forEach((c, i) => gl.uniform3fv(at[`uC${i}`], rgb(c)));
  const set = (k: string, v: number) => gl.uniform1f(at[k], v);
  set("uTime", s.time); set("uFlow", s.flow); set("uClock", s.clock); set("uLevel", Math.max(0, s.level)); set("uIn", s.rin); set("uOut", s.rout); set("uSpin", s.spin); set("uBuild", s.build); set("uPx", px); set("uMorph", s.soft);
  gl.uniform1fv(at.uW, s.w);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  to.clearRect(0, 0, to.canvas.width, to.canvas.height);
  const k = 1 + 0.08 * Math.max(0, s.level) + 0.16 * s.kick, w = to.canvas.width, d = (w / 1.3) * k;
  to.drawImage(canvas, 1, canvas.height - px - 3, px + 2, px + 2, (w - d) / 2, (w - d) / 2, d, d);
  return true;
}
