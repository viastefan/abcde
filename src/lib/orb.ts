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
/** Dunkler Grund, dann drei helle Töne, durch die das Licht wandert. */
export const ORB_COLORS: Record<"dark" | "light", string[]> = { dark: ["#04121f", "#19e3b1", "#3a7bff", "#c64bff"], light: ["#0b1530", "#0aa884", "#2756e6", "#9a2fe0"] };

const FLOW: Record<OrbMode, number> = { idle: 0.25, listening: 0.45, thinking: 0.5, searching: 0.9, creating: 0.35, speaking: 0.9 };
const MODES: OrbMode[] = ["idle", "listening", "thinking", "searching", "creating", "speaking"];
/** Sekunden für einmal „erstellen": aufwickeln, halten, zerfließen. */
const BUILD = 4.6;

/** Laufende Werte einer Kugel: Zustände gehen weich ineinander über, nichts springt. */
export class OrbSim {
  time = 0; clock = 2; flow = 7; rin = 0.3; rout = 0.3; spin = 1; build = 0.3; level = 0.15; kick = 0;
  private speed: number;
  w: number[];
  constructor(mode: OrbMode) { this.speed = FLOW[mode]; this.w = MODES.map((m) => Number(m === mode)); }
  /** Standbild bei „Bewegung reduzieren": zeigt trotzdem, was Nello gerade tut. */
  still(mode: OrbMode) { this.w = MODES.map((m) => Number(m === mode)); }
  step(dt: number, mode: OrbMode, level?: number) {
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
uniform float uTime; uniform float uFlow; uniform float uClock; uniform float uLevel; uniform float uIn; uniform float uOut; uniform float uSpin; uniform float uBuild; uniform float uPx;
uniform float uW[6];
varying vec2 vUv;
const float TAU = 6.2831853;
${ORB_BODY}
vec3 orbHue(float t) {
  float h = fract(t) * 3.0;
  if (h < 1.0) return mix(uC1, uC2, smoothstep(0.0, 1.0, h));
  if (h < 2.0) return mix(uC2, uC3, smoothstep(0.0, 1.0, h - 1.0));
  return mix(uC3, uC1, smoothstep(0.0, 1.0, h - 2.0));
}
void main() {
  vec2 p = vUv * 2.0 - 1.0;
  float r = length(p);
  float alpha = smoothstep(1.0, 1.0 - 4.0 / uPx, r);
  if (alpha <= 0.0) { gl_FragColor = vec4(0.0); return; }
  vec3 n = vec3(p, sqrt(max(0.0, 1.0 - r * r)));
  float a = atan(p.y, p.x);
  vec3 q = n * 0.9 + vec3(0.0, 0.0, uFlow * 0.3);
  vec3 warp = vec3(fbm(q + uFlow * 0.15), fbm(q + 4.3), fbm(q - uFlow * 0.12));
  float field = fbm(q + warp * (0.9 + uLevel * 1.8));
  float ribIdle = pow(0.5 + 0.5 * sin(field * 9.0 + uFlow * 0.6), 18.0) + 0.45 * pow(0.5 + 0.5 * sin(field * 5.0 - uFlow * 0.4 + 2.0), 30.0);
  float ribListen = pow(0.5 + 0.5 * sin(field * 2.5 + r * 16.0 + uIn * TAU), 12.0) * smoothstep(0.05, 0.6, r);
  float ribThink = pow(0.5 + 0.5 * sin(2.0 * a + r * 7.0 - uSpin + field * 3.0), 10.0);
  vec2 seek = vec2(0.5 * sin(uClock * 1.3), 0.42 * sin(uClock * 0.9 + 1.2));
  vec2 ds = p - seek;
  float ping = fract(uClock * 1.4);
  float pw = (length(ds) - ping * 0.4) * 28.0;
  float ribSearch = 1.3 * exp(-dot(ds, ds) * 16.0) + 0.7 * exp(-pw * pw) * (1.0 - ping) + 0.12 * ribIdle;
  float lines = pow(0.5 + 0.5 * sin(n.y * 26.0 + field * 0.8), 10.0);
  float front = mix(-1.15, 1.15, smoothstep(0.0, 0.5, uBuild));
  float melt = smoothstep(0.72, 0.92, uBuild);
  float wound = (1.0 - smoothstep(front - 0.05, front + 0.05, n.y)) * (1.0 - melt);
  float ew = (n.y - front) * 12.0;
  float ribCreate = mix(ribIdle * 0.35, lines, wound) + exp(-ew * ew) * (1.0 - smoothstep(0.44, 0.5, uBuild));
  float ribSpeak = pow(0.5 + 0.5 * sin(field * 1.5 + r * 8.0 - uOut * TAU), 4.0) * (0.55 + 0.8 * uLevel);
  float ribbon = ribIdle * uW[0] + ribListen * uW[1] + ribThink * uW[2] + ribSearch * uW[3] + ribCreate * uW[4] + ribSpeak * uW[5];
  vec3 L = normalize(mix(vec3(-0.45, 0.6, 0.65), vec3(seek * 1.2, 0.55), uW[3]));
  float diffuse = max(dot(n, L), 0.0);
  float cloud = smoothstep(0.2, 0.85, field);
  vec3 glow = orbHue(field * 0.9 + n.x * 0.16 - n.y * 0.22 + warp.x * 0.5 + uTime * 0.03 - 0.2) * (0.16 + 0.95 * cloud);
  glow += orbHue(field * 0.9 + 0.22 + warp.y * 0.5 + uTime * 0.03) * cloud * cloud * cloud * 1.3;
  glow *= (0.4 + 0.45 * n.z + 0.45 * diffuse) * (0.8 + 0.6 * uLevel);
  glow += orbHue(field * 1.8 + n.y * 0.35 + uTime * 0.03 + 0.2) * clamp(ribbon * (0.55 + uLevel * 0.45), 0.0, 1.6) * (0.6 + 0.8 * diffuse) * 2.0;
  float grey = dot(glow, vec3(0.299, 0.587, 0.114));
  glow = max(vec3(0.0), mix(vec3(grey), glow, 1.5));
  float rim = pow(1.0 - n.z, 3.0);
  float key = pow(max(dot(n, normalize(vec3(-0.42, 0.62, 0.66))), 0.0), 46.0);
  float soft = pow(max(dot(n, normalize(vec3(-0.35, 0.75, 0.56))), 0.0), 7.0);
  glow += vec3(1.0) * (key * 2.0 + soft * 0.14) + orbHue(a / TAU + uTime * 0.04) * rim * 0.55;
  vec3 lit = vec3(1.0) - exp(-glow * 1.3);
  vec3 col = uC0 * 0.5 * (vec3(1.0) - lit) + lit;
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
  for (const k of ["uC0", "uC1", "uC2", "uC3", "uTime", "uFlow", "uClock", "uLevel", "uIn", "uOut", "uSpin", "uBuild", "uPx", "uW"]) at[k] = gl.getUniformLocation(prog, k);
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
  set("uTime", s.time); set("uFlow", s.flow); set("uClock", s.clock); set("uLevel", Math.max(0, s.level)); set("uIn", s.rin); set("uOut", s.rout); set("uSpin", s.spin); set("uBuild", s.build); set("uPx", px);
  gl.uniform1fv(at.uW, s.w);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  to.clearRect(0, 0, to.canvas.width, to.canvas.height);
  const k = 1 + 0.08 * Math.max(0, s.level) + 0.16 * s.kick, w = to.canvas.width, d = (w / 1.3) * k;
  to.drawImage(canvas, 1, canvas.height - px - 3, px + 2, px + 2, (w - d) / 2, (w - d) / 2, d, d);
  return true;
}
