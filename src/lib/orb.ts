/**
 * Nello als blaue Seide, dieselbe wie auf der Website (Stefan, 31.12.2026, 14:58: „das neue von der Website nehmen, überall in der App"; dort
 * `src/lib/seide.ts`). Eine Scheibe aus Stoff dreht und faltet sich in einem unsichtbaren Ball: flach zart, von der Seite gesehen satt.
 * Dieselbe Rechnung steht in ios/Stundello/Design/NelloOrb.swift und android ui/components/NelloOrb.kt: Änderungen immer an allen drei Stellen.
 * Was Nello tut, sieht man am Stoff: Zuhören schlägt Wellen aus der Mitte, Denken faltet frei, beim Suchen wandert eine Delle, beim Erstellen
 * läuft eine Falte quer hindurch, beim Sprechen atmet er im Takt der Stimme. Fertig: der Stoff zieht sich zum Haken zusammen.
 *
 * Browser erlauben nur etwa 16 WebGL-Flächen je Seite, Nello steht oft öfter da. Darum zeichnet EINE unsichtbare Fläche alle nacheinander,
 * jede Stelle kopiert ihr Bild auf ihre eigene kleine Leinwand.
 */
export type OrbMode = "idle" | "listening" | "thinking" | "searching" | "creating" | "speaking";

/** Wie schnell sich der Stoff bewegt. */
const FLOW: Record<OrbMode, number> = { idle: 1, listening: 1.3, thinking: 2.3, searching: 1.8, creating: 1.4, speaking: 2.7 };
const MODES: OrbMode[] = ["idle", "listening", "thinking", "searching", "creating", "speaking"];
/** Sekunden, die eine Falte beim Erstellen quer über den Stoff braucht. */
const BUILD = 2.4;

/** Laufende Werte eines Nello: Zustände gehen weich ineinander über, nichts springt. */
export class OrbSim {
  clock = 2; flow = 5.2; build = 0; level = 0.05; kick = 0;
  /** 0 Stoff, 1 Haken: derselbe Stoff zieht sich zum Haken zusammen (Stefan, 26.12.2026, 23:01), nie ein Kreis drumherum. */
  morph = 0;
  get soft() { const x = this.morph; return x * x * x * (x * (x * 6 - 15) + 10); }
  private speed: number;
  w: number[];
  constructor(mode: OrbMode) { this.speed = FLOW[mode]; this.w = MODES.map((m) => Number(m === mode)); }
  /** Standbild bei „Bewegung reduzieren": zeigt trotzdem, was Nello gerade tut. */
  still(mode: OrbMode, done = false) { this.w = MODES.map((m) => Number(m === mode)); this.morph = Number(done); }
  step(dt: number, mode: OrbMode, level?: number, done = false) {
    this.morph = Math.min(1, Math.max(0, this.morph + (done ? dt : -dt) / 0.72));
    const ease = 1 - Math.exp(-dt * 3.2);
    this.clock += dt;
    this.speed += (FLOW[mode] - this.speed) * ease;
    this.w = this.w.map((v, i) => v + (Number(MODES[i] === mode) - v) * ease);
    this.flow += (this.speed + 5 * this.kick) * dt;
    // Eine angefangene Falte läuft immer zu Ende.
    if (mode === "creating" || this.build > 0) { this.build += dt / BUILD; if (this.build >= 1) this.build = mode === "creating" ? this.build - 1 : 0; }
    // Sprechen: gut vier Silben je Sekunde, ungleich betont.
    const z = this.clock, silbe = Math.pow(Math.abs(Math.sin(z * 13.2)), 1.3) * (0.62 + 0.38 * Math.sin(z * 5.1 + 1.3)) * (Math.sin(z * 2.3) > -0.86 ? 1 : 0.1);
    const goal = level || (mode === "speaking" ? silbe : mode === "listening" ? 0.25 + 0.25 * Math.sin(z * 3.1) * Math.sin(z * 1.7) : 0.05 + 0.05 * Math.sin(z * 1.1));
    this.level += (goal - this.level) * (1 - Math.exp(-dt * 18));
    this.kick *= Math.exp(-dt * 4);
  }
  /** Was der Schattierer braucht. `size`: Durchmesser auf dem Bildschirm; klein bleibt der Stoff fast rund, sonst erkennt man ihn nicht. */
  look(size: number, dark: boolean) {
    const [, hoert, denkt, sucht, baut, spricht] = this.w, busy = denkt + sucht * 0.5 + baut * 0.4, ruhe = size < 60 ? 1 - 0.5 * Math.min(1, busy) : 0;
    const seek = sucht / Math.max(0.001, sucht + hoert), z = this.clock;
    return {
      t: this.flow, ruhe, wechsel: this.build, morph: this.soft,
      radius: (1 - 0.13 * spricht - 0.08 * hoert + 0.13 * Math.max(0, this.level) * Math.min(1, spricht + hoert)) * (1 + 0.14 * this.kick),
      kraft: 1.25 + 0.35 * spricht + 0.25 * Math.max(0, this.level) + (dark ? 0.35 : 0) + (size < 60 ? 0.7 : 0),
      maus: [0.5 * Math.sin(z * 1.3) * seek, 0.42 * Math.sin(z * 0.9 + 1.2) * seek, Math.min(1, 0.42 * hoert + 1.05 * sucht)] as [number, number, number],
      nacht: dark ? 1 : 0,
    };
  }
}

const VERT = `#version 300 es
precision highp float;
in vec2 a;
uniform float t, radius, ruhe, wechsel, morph;
uniform vec3 maus;
out vec2 m; out float nz;
vec2 rund(vec2 g){
  if (abs(g.x) > abs(g.y)) { float w = .785398*g.y/g.x; return g.x*vec2(cos(w), sin(w)); }
  if (g.y == 0.) return vec2(0.);
  float w = .785398*g.x/g.y; return g.y*vec2(sin(w), cos(w));
}
vec3 dreheY(vec3 p, float w){ float c = cos(w), s = sin(w); return vec3(c*p.x + s*p.z, p.y, c*p.z - s*p.x); }
vec3 dreheX(vec3 p, float w){ float c = cos(w), s = sin(w); return vec3(p.x, c*p.y - s*p.z, c*p.z + s*p.y); }
// Der Haken als Band: entlang der Striche, quer dazu die Breite, die Enden rund.
vec2 haken(vec2 g){
  const vec2 A = vec2(-.56, -.02), B = vec2(-.18, -.42), C = vec2(.58, .45); const float dick = .19;
  float l1 = length(B - A), l2 = length(C - B), w = mix(-dick, l1 + l2 + dick, g.x*.5 + .5);
  vec2 e = (B - A)/l1, f = (C - B)/l2, mitte = w < l1 ? A + e*w : B + f*(w - l1), r = normalize(mix(e, f, smoothstep(l1 - .12, l1 + .12, w)));
  float kappe = max(max(-w, w - l1 - l2), 0.)/dick;
  return mitte + vec2(-r.y, r.x)*g.y*dick*sqrt(max(0., 1. - kappe*kappe));
}
vec3 ort3(vec2 g){
  vec2 s = rund(g);
  vec3 p = vec3(s, 0.);
  float frei = 1. - ruhe;
  float w1 = frei*(.55*sin(t*.31) + .95*sin(t*.47 + 1.)*sin(1.5*s.y + t*.6) + .8*sin(t*.23 + 2.)*s.x);
  float w2 = frei*(.5*sin(t*.37 + 4.) + .9*sin(t*.29 + .5)*sin(1.7*s.x - t*.5) + .7*sin(t*.41)*s.y);
  w1 += ruhe*(.2*sin(t*.33) + .34*sin(1.8*s.y + t*.3)*s.x*s.x);
  w2 += ruhe*(.17*sin(t*.27 + 1.3) + .5*sin(t*.21 + .6)*smoothstep(.35, 1., abs(s.y))*s.y);
  float lauf = s.x + .16*sin(2.2*s.y + t*.4) - mix(-1.5, 1.5, wechsel);
  w1 += 1.15*sin(3.14159*wechsel)*exp(-lauf*lauf*9.);
  vec2 zm = s - maus.xy; float lm = length(zm), gm = maus.z*exp(-lm*lm*3.4), ring = .30*sin(8.5*lm - t*3.4);
  w1 += gm*(1.1*zm.x + ring*zm.x/(lm + .12)); w2 -= gm*(1.1*zm.y + ring*zm.y/(lm + .12));
  p = dreheX(dreheY(p, w1), w2);
  return morph > 0. ? mix(p, vec3(haken(g), 0.), morph) : p;
}
void main(){
  vec3 p = ort3(a);
  const float e = .012;
  nz = normalize(cross(ort3(a + vec2(e, 0.)) - ort3(a - vec2(e, 0.)), ort3(a + vec2(0., e)) - ort3(a - vec2(0., e))) + vec3(0., 0., 1e-7)).z;
  m = rund(a);
  gl_Position = vec4(p.xy*radius, 0., 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 m; in float nz; out vec4 o;
uniform float t, kraft, morph, nacht;
void main(){
  float r = length(m), d = .25*sin(t*.13);
  // Farbband quer über den Stoff, nur Blau: Hellblau, Blau, Dunkelblau, Eisblau. Es wandert und dreht langsam.
  float x = dot(m, vec2(cos(d), sin(d))), y = dot(m, vec2(-sin(d), cos(d)));
  float u = x + .2*sin(1.9*y + t*.27) + .14*sin(t*.19 + 1.);
  vec3 c = mix(vec3(.36, .74, 1.), vec3(.16, .50, .98), smoothstep(-.24, .04, u));
  // Auf Schwarz leuchtet derselbe Stoff satter: aus Eisblau wird Himmelblau, sonst wirkte er grau.
  c = mix(c, mix(vec3(.07, .20, .68), vec3(.10, .27, .86), nacht), smoothstep(-.04, .13, u));
  c = mix(c, mix(vec3(.45, .62, .98), vec3(.24, .54, 1.), nacht), smoothstep(.15, .36, u));
  c = mix(c, mix(vec3(.78, .88, 1.), vec3(.50, .78, 1.), nacht), smoothstep(.32, .64, u));
  c = mix(c, mix(vec3(.12, .48, .94), vec3(.44, .74, 1.), smoothstep(-1., 1., u)), morph*.85);
  float dichte = .05 + .3*exp(-pow((u + .2)/.36, 2.)) + .42*exp(-pow((u - .12)/.17, 2.)) + .17*smoothstep(.1, .6, u);
  dichte = (dichte + .2*nacht)*mix(1., .72 + .28*sin(1.4*y - t*.2), .8);
  float dicke = min(1./max(abs(nz), .1), 7.);
  float s = 1. - exp(-dichte*kraft*(.55*dicke + .225*dicke*dicke + .25));
  s = max(s, .2*smoothstep(.985, .998, r)); // haarfeine Lichtkante, damit der Rand auf Weiß steht
  s = mix(s, 1., morph);
  o = vec4(c*s, s);
}`;

const NETZ = 90;
type Gl = { gl: WebGL2RenderingContext; canvas: HTMLCanvasElement; zahl: number; at: Record<string, WebGLUniformLocation | null> };
let shared: Gl | null | undefined;

function open(): Gl | null {
  const canvas = document.createElement("canvas"), gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
  if (!gl) return null;
  const part = (kind: number, text: string) => { const s = gl.createShader(kind)!; gl.shaderSource(s, text); gl.compileShader(s); return s; }, prog = gl.createProgram()!;
  gl.attachShader(prog, part(gl.VERTEX_SHADER, VERT)); gl.attachShader(prog, part(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  const p: number[] = [], i: number[] = [], n = NETZ + 1;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) p.push((x / NETZ) * 2 - 1, (y / NETZ) * 2 - 1);
  for (let y = 0; y < NETZ; y++) for (let x = 0; x < NETZ; x++) { const k = y * n + x; i.push(k, k + 1, k + n, k + 1, k + n + 1, k + n); }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(i), gl.STATIC_DRAW);
  const loc = gl.getAttribLocation(prog, "a");
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.enable(gl.CULL_FACE);
  const at: Gl["at"] = {};
  for (const k of ["t", "radius", "ruhe", "wechsel", "morph", "maus", "kraft", "nacht"]) at[k] = gl.getUniformLocation(prog, k);
  // Nimmt das System die Fläche weg (Handy im Hintergrund), beim nächsten Bild eine neue holen.
  canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); shared = undefined; });
  return { gl, canvas, zahl: i.length, at };
}

/** Einen Nello auf seine Leinwand zeichnen (sie ist 1,3-mal so groß wie er). `false`: kein WebGL, dann bleibt der ruhige Verlauf darunter stehen. */
export function paintOrb(to: CanvasRenderingContext2D, size: number, s: OrbSim, dark: boolean): boolean {
  if (shared === undefined) shared = open();
  if (!shared) return false;
  const { gl, canvas, zahl, at } = shared, w = to.canvas.width, l = s.look(size, dark);
  // Nur wachsen: Größe ändern kostet mehr, als einen Ausschnitt zu zeichnen.
  if (canvas.width < w || canvas.height < w) canvas.width = canvas.height = w;
  gl.viewport(0, 0, w, w);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  gl.uniform1f(at.t, l.t); gl.uniform1f(at.radius, Math.min(1, l.radius / 1.3)); gl.uniform1f(at.ruhe, l.ruhe); gl.uniform1f(at.wechsel, l.wechsel); gl.uniform1f(at.morph, l.morph);
  gl.uniform1f(at.kraft, l.kraft); gl.uniform1f(at.nacht, l.nacht); gl.uniform3fv(at.maus, l.maus);
  // Erst was hinten liegt, dann was vorne liegt: so stimmen die Falten.
  for (const seite of [gl.FRONT, gl.BACK]) { gl.cullFace(seite); gl.drawElements(gl.TRIANGLES, zahl, gl.UNSIGNED_SHORT, 0); }
  to.clearRect(0, 0, w, w);
  to.drawImage(canvas, 0, canvas.height - w, w, w, 0, 0, w, w);
  return true;
}
