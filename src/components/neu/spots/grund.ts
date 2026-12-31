/**
 * Farbgrund der Spots: große, weiche Farbflächen mit grobem Korn in den Übergängen (Stefans Vorlage vom 31.12.2026, 22 Uhr). Alle Spots teilen sich eine Grafikfläche; gerechnet wird nur, was gerade offen ist.
 * Die Bewegung ist nach 15 Sekunden genau wieder am Anfang. Ohne WebGL steht ein einfacher Verlauf aus denselben Farben.
 */
export type Farben = { c: [string, string, string, string]; /** Richtung, Dichte, Lage */ r?: number; k?: number; s?: number; korn?: number };
const FRAG = `#version 300 es
precision highp float; uniform vec2 g; uniform float t, r, k, s, korn; uniform vec3 c[4]; out vec4 o;
float h(vec2 p, float z){ uvec3 v = uvec3(uint(p.x), uint(p.y), uint(z)); v = v*1664525u + 1013904223u; v.x += v.y*v.z; v.y += v.z*v.x; v.z += v.x*v.y; v ^= v >> 16u; v.x += v.y*v.z; return float(v.x >> 8u)/16777215.; }
void main(){
  vec2 p = (gl_FragCoord.xy - .5*g)/min(g.x, g.y)*.9; float a = t*.41888; // 2 Pi in 15 Sekunden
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
  ort = Object.fromEntries(["g", "t", "r", "k", "s", "korn", "c[0]"].map((n) => [n, x.getUniformLocation(pr, n)]));
  return (gl = x);
}
const zahl = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);

/** Malt den Grund in eine Fläche. Gibt falsch zurück, wenn es kein WebGL gibt. */
export function grund(ziel: HTMLCanvasElement, f: Farben, t: number): boolean {
  const x = bereit(), ctx = ziel.getContext("2d"); if (!x || !ctx || !flaeche) return false;
  const b = ziel.width, h = ziel.height; if (!b || !h) return true;
  if (flaeche.width < b || flaeche.height < h) { flaeche.width = Math.max(flaeche.width, b); flaeche.height = Math.max(flaeche.height, h); }
  x.viewport(0, 0, b, h); x.uniform2f(ort.g, b, h); x.uniform1f(ort.t, t); x.uniform1f(ort.r, f.r ?? 0.4); x.uniform1f(ort.k, f.k ?? 2.4); x.uniform1f(ort.s, f.s ?? 0); x.uniform1f(ort.korn, f.korn ?? 0.5);
  x.uniform3fv(ort["c[0]"], new Float32Array(f.c.flatMap(zahl))); x.drawArrays(x.TRIANGLES, 0, 3);
  ctx.drawImage(flaeche, 0, flaeche.height - h, b, h, 0, 0, b, h);
  return true;
}
