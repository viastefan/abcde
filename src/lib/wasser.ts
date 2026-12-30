/**
 * Wasser auf Nello (Stefan, 30.12.2026: „wasser spritzen andeuten für reinigung"). Tropfen perlen auf der Seide, brechen das App-Bild dahinter,
 * laufen nach unten und fließen zusammen. Die Maus wischt sie weg, dann spritzt es über den Rand.
 * Technik: Jeder Tropfen malt einen weichen Fleck in ein Höhenfeld. Wo es hoch genug ist, steht Wasser; aus der Neigung kommen Brechung und Glanz.
 * Einheit ist überall Nellos Radius, y zeigt nach unten.
 */
const SEITE = 3.6, FELD = 1024, MAX = 220; // Kantenlänge des Felds in Radien, in Punkten, höchste Tropfenzahl

const TV = `#version 300 es
in vec2 a; in vec4 p; in vec2 v; out vec2 k; out float r; // p: Ort, Größe, Streckung; v: Richtung
void main(){ k = a; r = p.z; vec2 d = a*p.z*1.85*vec2(p.w, 1./sqrt(p.w)); gl_Position = vec4((p.xy + vec2(v.x*d.x - v.y*d.y, v.y*d.x + v.x*d.y))/${(SEITE / 2).toFixed(2)}, 0., 1.); }`;
const TF = `#version 300 es
precision highp float; in vec2 k; in float r; out vec4 o;
void main(){ float d = max(1. - dot(k, k), 0.); d *= d; o = vec4(d, d*r*8., 0., 1.); }`;
const BV = `#version 300 es
in vec2 a; uniform vec2 res, mitte; uniform float radius; out vec2 u;
void main(){ u = a*.5 + .5; vec2 q = (mitte + a*radius*${(SEITE / 2).toFixed(2)})/res*2. - 1.; gl_Position = vec4(q.x, -q.y, 0., 1.); }`;
const BF = `#version 300 es
precision highp float; in vec2 u; out vec4 o;
uniform sampler2D feld, szene; uniform float nass;
void main(){
  vec4 z = texture(feld, u); float f = z.r;
  const float e = 1.5/${FELD}.;
  float schatten = smoothstep(.15, .8, texture(feld, u - vec2(.0035, .007)).r)*.13;
  float da = smoothstep(.45, .55, f);
  if (f + schatten < .01) discard;
  vec2 g = vec2(texture(feld, u + vec2(e, 0.)).r - texture(feld, u - vec2(e, 0.)).r, texture(feld, u + vec2(0., e)).r - texture(feld, u - vec2(0., e)).r);
  float rand = 1. - clamp((f - .5)*2., 0., 1.), r = z.g/max(f, .001)/8.;
  vec2 n = -g/max(length(g), 1e-5)*pow(rand, .8); // zeigt nach außen, am Rand 1
  vec4 s = texture(szene, vec2(u.x, 1. - u.y) - vec2(n.x, -n.y)*r*1.9/${SEITE.toFixed(1)});
  vec3 c = s.rgb + (1. - s.a)*vec3(.992);
  // Nellos Farben sammeln sich am Rand des Tropfens
  float x = (u.x - .5)*${SEITE.toFixed(1)};
  vec3 ton = mix(mix(vec3(.30, .74, .16), vec3(1., .66, .15), smoothstep(-.5, .05, x)), vec3(.96, .52, .78), smoothstep(.1, .7, x));
  c = mix(c, ton, .16*(1. - s.a)); // auf Weiß braucht der Tropfen etwas Körper
  float kante = pow(rand, 3.);
  c = mix(c, ton*.82, kante*.5);
  c += .34*exp(-dot(n - vec2(.42, .5), n - vec2(.42, .5))*5.);
  c = mix(c, vec3(1.), exp(-dot(n + vec2(.36, .46), n + vec2(.36, .46))*34.));
  o = vec4(mix(ton*.45*schatten, c, da), mix(schatten, 1., da))*nass;
}`;

type Tropfen = { x: number; y: number; vx: number; vy: number; r: number; ziel: number; frei: boolean; alt: number };
const zufall = (a: number, b: number) => a + Math.random() * (b - a);

export class Wasser {
  private t: Tropfen[] = [];
  private daten = new Float32Array(MAX * 6);
  private pTropfen; private pBild; private vTropfen; private vBild; private puffer; private feld; private szene; private rahmen;
  private kante = 0; private pause = 2.4;
  constructor(private gl: WebGL2RenderingContext) {
    const teil = (art: number, text: string) => { const s = gl.createShader(art)!; gl.shaderSource(s, text); gl.compileShader(s); return s; };
    const bau = (v: string, f: string) => { const p = gl.createProgram()!; gl.attachShader(p, teil(gl.VERTEX_SHADER, v)); gl.attachShader(p, teil(gl.FRAGMENT_SHADER, f)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) console.error(gl.getProgramInfoLog(p)); return p; };
    this.pTropfen = bau(TV, TF); this.pBild = bau(BV, BF);
    const ecken = gl.createBuffer(); this.puffer = gl.createBuffer();
    const vao = (p: WebGLProgram) => { const v = gl.createVertexArray(); gl.bindVertexArray(v); gl.bindBuffer(gl.ARRAY_BUFFER, ecken); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0); return v; };
    gl.bindBuffer(gl.ARRAY_BUFFER, ecken);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    this.vBild = vao(this.pBild); this.vTropfen = vao(this.pTropfen);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.puffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.daten.byteLength, gl.DYNAMIC_DRAW);
    for (const [n, anz, ab] of [["p", 4, 0], ["v", 2, 16]] as const) { const o = gl.getAttribLocation(this.pTropfen, n); gl.enableVertexAttribArray(o); gl.vertexAttribPointer(o, anz, gl.FLOAT, false, 24, ab); gl.vertexAttribDivisor(o, 1); }
    gl.bindVertexArray(null);
    const textur = () => { const x = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, x); for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE); for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR); return x; };
    this.szene = textur(); this.feld = textur();
    const halb = gl.getExtension("EXT_color_buffer_float") || gl.getExtension("EXT_color_buffer_half_float");
    if (halb) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, FELD, FELD, 0, gl.RGBA, gl.HALF_FLOAT, null);
    else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, FELD, FELD, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    this.rahmen = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rahmen);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.feld, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    for (let i = 0; i < 9; i++) this.perle(true);
  }
  private neu(x: number, y: number, vx: number, vy: number, r: number, frei: boolean, ziel = r) { if (this.t.length < MAX) this.t.push({ x, y, vx, vy, r, ziel, frei, alt: 0 }); }
  /** Ein Tropfen perlt auf der Seide aus. Bevorzugt zum Rand hin, damit die App in der Mitte lesbar bleibt. */
  private perle(fertig = false) {
    const w = zufall(0, 6.283), a = Math.pow(Math.random(), 0.5) * 0.86, z = 0.014 + Math.pow(Math.random(), 1.8) * 0.05;
    this.neu(Math.cos(w) * a, Math.sin(w) * a, 0, 0, fertig ? z : 0.002, false, z);
  }
  /** Spritzer: mehrere Strahlen, jeder reißt im Flug in Tropfen auf. */
  spritz(x: number, y: number, dx: number, dy: number, strahlen: number, kraft: number) {
    const w0 = Math.atan2(dy, dx);
    for (let s = 0; s < strahlen; s++) {
      const w = w0 + zufall(-0.75, 0.75), k = kraft * zufall(0.55, 1.15), dick = zufall(0.012, 0.032), n = 3 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) { const q = i / n, v = k * (0.62 + 0.5 * q); this.neu(x + Math.cos(w) * q * 0.07, y + Math.sin(w) * q * 0.07, Math.cos(w + zufall(-0.05, 0.05)) * v, Math.sin(w) * v, dick * (1 - 0.55 * q) * zufall(0.75, 1.1), true); }
    }
  }
  /** `maus`: Ort und Tempo in Radien. */
  schritt(dt: number, maus: { x: number; y: number; vx: number; vy: number }) {
    const tempo = Math.hypot(maus.vx, maus.vy), rad = Math.hypot(maus.x, maus.y);
    this.kante -= dt; this.pause -= dt;
    if (rad < 1.02 && tempo > 1.6 && this.kante < 0) {
      this.kante = 0.16;
      this.spritz(maus.x, maus.y, maus.vx, maus.vy - tempo * 0.35, Math.min(5, 1 + Math.floor(tempo * 0.7)), Math.min(2.3, 0.7 + tempo * 0.28));
    }
    // Von selbst nur ab und zu ein kleiner Spritzer am oberen Rand.
    if (this.pause < 0) { this.pause = zufall(4.5, 8); const w = zufall(-2.7, -0.45); this.spritz(Math.cos(w) * 0.93, Math.sin(w) * 0.93, Math.cos(w), Math.sin(w) - 0.5, 4, 1.25); }
    let perlen = 0;
    for (const p of this.t) {
      p.alt += dt;
      if (p.frei) { p.vy += 2.5 * dt; const b = Math.exp(-dt * 0.55); p.vx *= b; p.vy *= b; p.r -= dt * (0.0045 + p.r * 0.32); }
      else {
        perlen++;
        p.r += (p.ziel - p.r) * Math.min(1, dt * 0.8);
        // Schwere Tropfen laufen stockend los und nehmen kleine mit.
        p.vy = Math.max(0, p.r - 0.03) * 3.2 * Math.max(0, Math.sin(p.alt * 0.9 + p.ziel * 900)); p.vx = p.vy * 0.25 * Math.sin(p.alt * 1.7);
        const d = Math.hypot(p.x - maus.x, p.y - maus.y);
        if (d < 0.17 + p.r && tempo > 0.35) { p.frei = true; const w = zufall(-0.6, 0.6), k = Math.min(2.2, tempo) * zufall(0.4, 0.9); const a = Math.atan2(maus.vy, maus.vx) + w; p.vx = Math.cos(a) * k; p.vy = Math.sin(a) * k - 0.35; }
        else if (Math.hypot(p.x, p.y) > 0.94) { p.frei = true; p.vy = 0.1; }
      }
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    this.t = this.t.filter((p) => p.r > 0.003 && Math.abs(p.x) < SEITE / 2 && p.y < SEITE / 2);
    if (perlen < 11 && Math.random() < dt * 0.9) this.perle();
  }
  /** Nach der Seide aufrufen: nimmt das fertige Bild als Hintergrund für die Brechung. */
  malen(x: number, y: number, radius: number, breite: number, hoehe: number, nass: number) {
    const gl = this.gl, cv = gl.canvas as HTMLCanvasElement, d = cv.width / breite;
    if (nass < 0.01 || !this.t.length) return;
    this.t.forEach((p, i) => { const v = Math.hypot(p.vx, p.vy); this.daten.set([p.x, p.y, p.r, p.frei ? 1 + Math.min(0.9, v * 0.4) : 1, v > 1e-4 ? p.vx / v : 1, v > 1e-4 ? p.vy / v : 0], i * 6); });
    const seite = Math.round(radius * SEITE * d);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.szene);
    if (this.gross !== seite) { this.gross = seite; gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, seite, seite, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); }
    gl.copyTexSubImage2D(gl.TEXTURE_2D, 0, 0, 0, Math.round(x * d - seite / 2), Math.round((hoehe - y) * d - seite / 2), seite, seite);
    gl.disable(gl.CULL_FACE);
    // 1. Höhenfeld
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.rahmen); gl.viewport(0, 0, FELD, FELD); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.blendFunc(gl.ONE, gl.ONE); gl.useProgram(this.pTropfen); gl.bindVertexArray(this.vTropfen);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.puffer); gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.daten, 0, this.t.length * 6);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.t.length);
    // 2. Wasser
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, cv.width, cv.height);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.useProgram(this.pBild); gl.bindVertexArray(this.vBild);
    gl.bindTexture(gl.TEXTURE_2D, this.feld);
    const u = (n: string) => gl.getUniformLocation(this.pBild, n);
    this.orte ??= [u("feld"), u("szene"), u("res"), u("mitte"), u("radius"), u("nass")];
    const [f, s, r, m, ra, na] = this.orte;
    gl.uniform1i(f, 0); gl.uniform1i(s, 1); gl.uniform2f(r, breite, hoehe); gl.uniform2f(m, x, y); gl.uniform1f(ra, radius); gl.uniform1f(na, nass);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindVertexArray(null); gl.enable(gl.CULL_FACE);
  }
  private gross = 0; private orte?: (WebGLUniformLocation | null)[];
}
