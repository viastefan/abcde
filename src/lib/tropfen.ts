/**
 * Flüssige Tropfen im Kopf der Startseite (Stefan, 31.12.2026: "mehrere Tropfen unterschiedlicher Form, animiert, darin ab und zu Bilder").
 * Alle Tropfen sind eine einzige Fläche: kommen sie sich nahe, ziehen sie sich an, laufen zusammen und reißen wieder ab.
 * Jeder Tropfen ist eine Kugel, in der mehrere Bilder nebeneinander schweben und langsam vorbeiziehen (Stefan, 31.12.2026: "das Gefühl einer Kugel, wo andere Screens auch drin sind"): eine endlose Wand aus zwölf Feldern, über die Wölbung gelegt.
 * Beim Scrollen wird alles flach (`flach`): Bilder, Licht und Farbe gehen in ruhiges Weiß über, daraus wird der Behälter. Im Rand bricht sich das Bild wie in Wasser. Die Fläche ist gewölbt (Stefan, 31.12.2026: "mehr wie 3D-Wassertropfen"): Lichtpunkt oben links, gebündeltes Licht unten rechts, dunkler Rand, Schatten auf dem Grund mit einem hellen Fleck darin. Ohne Bild trägt ein Tropfen Nellos Seide (dieselben Farben wie in seide.ts).
 */
export const HOECHSTENS = 10;

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
#define N ${HOECHSTENS}
out vec4 aus;
uniform vec2 res;       // Fläche in CSS-Pixeln
uniform float dpr, t, k; // k: ab welchem Abstand sich zwei Tropfen anziehen
uniform vec4 ort[N];    // x, y, Radius, Phase
uniform vec4 form[N];   // Breite, Höhe, Drehung, Spitze nach oben
uniform vec4 lage[N];   // Unruhe des Rands, Streckung x, Streckung y, Anteil Bild (0: Seide)
uniform vec4 bild[N];   // Ort auf der Bilderwand (in Feldern), Felder je Radius, Handschuh erlaubt
uniform vec4 stil;       // x: klare Linse statt Wasserkugel (0 bis 1), y: Kachel statt Kreis (0 bis 1), z: Fuge zwischen den Bildern (Anteil eines Felds, 0: sie laufen ineinander)
uniform sampler2D wand;

float einer(int i, vec2 px, out vec2 v){
  vec2 p = (px - ort[i].xy)/ort[i].z; v = p/lage[i].yz;
  float c = cos(form[i].z), s = sin(form[i].z), ph = ort[i].w;
  vec2 q = vec2(c*v.x + s*v.y, c*v.y - s*v.x)/form[i].xy;
  // Eine Blase, oben nur einen Hauch schmaler (Stefan, 31.12.2026, morgens: „wieder wie die Bubbles davor, aber minimal oben geformt").
  float h = smoothstep(-.2, 1.2, -q.y), tip = form[i].w; h *= h;
  q.y += tip*(.24*h - .05); q.x /= 1. - min(tip*.42*h, .7);
  float ne = 2. + 2.6*stil.y, l = stil.y > 0. ? pow(pow(abs(q.x), ne) + pow(abs(q.y), ne), 1./ne) : length(q), w = atan(q.y, q.x);
  float d = l - 1. - lage[i].x*(sin(2.*w + ph + t*.55) + .7*sin(3.*w - ph*1.7 + t*.38) + .3*sin(5.*w + ph + t*.7))*smoothstep(.1, .9, l);
  d *= ort[i].z*min(form[i].x*lage[i].y, form[i].y*lage[i].z);
  return d;
}
float alle(vec2 px, out float d[N], out vec2 v[N]){
  float s = 0.;
  for (int i = 0; i < N; i++) { d[i] = 1e5; v[i] = vec2(0.); if (ort[i].z < .5) continue; d[i] = einer(i, px, v[i]); s += exp(-d[i]/k); }
  return -k*log(max(s, 1e-30));
}
// Nellos Seide: Hellblau, Blau, Dunkelblau, Eisblau, mit feinen Fäden
vec3 seide(vec2 m, float ph){
  float w = .5 + .35*sin(t*.13 + ph), z = t + ph*3.;
  float x = dot(m, vec2(cos(w), sin(w))), y = dot(m, vec2(-sin(w), cos(w)));
  float u = x + .22*sin(1.9*y + z*.3) + .1*sin(3.7*y - z*.22) + .16*sin(z*.21 + 1.);
  vec3 c = mix(vec3(.42, .76, 1.), vec3(.18, .51, .98), smoothstep(-.3, .02, u));
  c = mix(c, vec3(.07, .20, .68), smoothstep(-.05, .13, u));
  c = mix(c, vec3(.45, .62, .98), smoothstep(.14, .34, u));
  c = mix(c, vec3(.80, .89, 1.), smoothstep(.32, .7, u));
  float dichte = .16 + .75*exp(-pow((u + .2)/.36, 2.)) + 1.5*exp(-pow((u - .1)/.16, 2.)) + .45*smoothstep(.1, .6, u);
  c = mix(vec3(.90, .955, 1.), c, 1. - exp(-dichte*1.7));
  c = mix(c, vec3(.94, .965, .99), .58);
  return c*(1. + .013*sin(u*64. + 3.*sin(y*3. + z*.2)) + .011*sin(u*151. + 2.*y));
}
float hs = 0.; // 1: dieser Tropfen darf den Gummihandschuh zeigen
// Die Bilderwand: vier Spalten, drei Reihen, endlos wiederholt, jede zweite Spalte um ein halbes Feld versetzt. Keine Fugen: an den Rändern laufen die Bilder weich ineinander wie im Wasser (Stefan, 31.12.2026: „sieht nicht aus wie ein Tropfen Wasser").
vec3 feldbild(vec2 z, vec2 l, float gr){
  const vec2 n = vec2(4., 3.); vec2 f = vec2(mod(z.x, 4.), mod(z.y, 3.)); if (hs < .5 && f.x > 1.5 && f.x < 2.5 && f.y > 1.5) f.x = 0.; // der Gummihandschuh nur in einem Tropfen
  return textureGrad(wand, (f + .5 + clamp(l*.86, -.492, .492))/n, vec2(gr*.86/n.x, 0.), vec2(0., gr*.86/n.y)).rgb;
}
vec3 hol(vec2 g, float gr){
  float sp = floor(g.x), y = g.y + .5*mod(sp, 2.);
  if (stil.z > 0.) { // helle Wand mit einzelnen Kacheln, runde Ecken, weich gerechnete Kanten
    vec2 zk = vec2(sp, floor(y)), lk = vec2(g.x, y) - zk - .5, h = vec2(.5 - stil.z*.5), ab = abs(lk) - h + .09; float dk = length(max(ab, 0.)) + min(max(ab.x, ab.y), 0.) - .09;
    return mix(vec3(.965, .972, .985), feldbild(zk, lk/(h*2.)*1.02, gr), 1. - smoothstep(-gr*.9, gr*.9, dk));
  }
  vec2 z = vec2(sp, floor(y)), l = vec2(g.x, y) - z - .5, w = .5*smoothstep(vec2(.41), vec2(.5), abs(l)), q = sign(l);
  vec3 c = feldbild(z, l, gr);
  if (w.y > 0.) c = mix(c, feldbild(z + vec2(0., q.y), l - vec2(0., q.y), gr), w.y);
  if (w.x > 0.) { float s2 = sp + q.x, y2 = g.y + .5*mod(s2, 2.); vec2 z2 = vec2(s2, floor(y2)); c = mix(c, feldbild(z2, vec2(g.x, y2) - z2 - .5, gr), w.x); }
  return c;
}
void main(){
  vec2 px = vec2(gl_FragCoord.x, res.y*dpr - gl_FragCoord.y)/dpr;
  float d[N], e[N]; vec2 v[N], z[N];
  float a = alle(px, d, v);
  if (a > k*2.6) { aus = vec4(0.); return; }
  // Schatten auf dem Grund, nach unten rechts versetzt; mitten darin bündelt der Tropfen das Licht.
  vec4 grund = vec4(0.);
  if (a > -2.) {
    float b = alle(px - vec2(.5, 1.2)*k, e, z), sch = 1. - smoothstep(-1.7*k, 1.35*k, b), kaust = exp(-pow((b + .75*k)/(.5*k), 2.));
    float al = .27*(1. - .42*stil.x)*sch*sch*(1. - .62*kaust); grund = vec4(mix(vec3(.22, .29, .42), vec3(.86, .93, 1.), kaust*.8)*al, al);
  }
  if (a > 2.) { aus = grund; return; }
  const float s = .75;
  vec2 g = vec2(alle(px + vec2(s, 0.), e, z), alle(px + vec2(0., s), e, z)) - a; float gl = max(length(g)/s, .25); vec2 n = g/max(length(g), 1e-5);
  float deck = clamp(.5 - a/gl*dpr, 0., 1.);
  if (deck <= 0.) { aus = grund; return; }
  // Wer an dieser Stelle zählt; im Hals zwischen zwei Tropfen gehen die Bilder weich ineinander über.
  float sum = 0., R = 0., ks = k*.42;
  for (int i = 0; i < N; i++) { e[i] = exp(-(d[i] - a)/ks); sum += e[i]; }
  for (int i = 0; i < N; i++) { e[i] /= sum; R += e[i]*ort[i].z; }
  float tief = clamp(-a/(R*.34), 0., 1.), rand = 1. - tief; rand *= rand*rand; // 1 am Rand, 0 innen
  // Wölbung: am Rand steil, in der Mitte flach. Daraus kommen Licht und Brechung.
  float hang = 1. - clamp(-a/(R*.92), 0., 1.); float voll = pow(hang, 1.35); hang = pow(hang, 2.1); vec3 W = normalize(vec3(n*hang, sqrt(max(1. - hang*hang, 0.)) + .04)), V = normalize(vec3(n*voll, sqrt(max(1. - voll*voll, 0.)) + .02));
  vec3 farbe = vec3(0.); float K = stil.x;
  for (int i = 0; i < N; i++) {
    if (e[i] < .004) continue;
    hs = bild[i].w; float ph = ort[i].w; vec3 st = seide(v[i] - n*rand*.33, ph), c = st;
    if (lage[i].w > 0.) {
      // auf die Kugel gelegt: in der Mitte groß, zum Rand hin rücken die Nachbarbilder zusammen
      vec2 m = v[i]; m.y -= .06*form[i].w; float l = min(length(m), .985); m *= mix(asin(l)/max(l, .001), 1., K*.85);
      float gr = bild[i].z/ort[i].z/dpr*(.72 + rand*2.8*(1. - .85*K));
      vec2 q = m - n*(rand*.44 + hang*hang*.16)*(1. - .72*K); c = hol(bild[i].xy + q*bild[i].z, gr);
      if (rand > .04 && K < .5) { vec2 f = n*rand*.011*bild[i].z; c.r = hol(bild[i].xy + q*bild[i].z + f, gr).r; c.b = hol(bild[i].xy + q*bild[i].z - f, gr).b; } // ein Hauch Farbe nur ganz außen, kein Regenbogen
      c = mix(st, c, lage[i].w*mix(mix(.3, .94, K), 1., smoothstep(.0, .5, tief))); // zum Rand hin wird das Bild zu klarem Wasser
    }
    farbe += c*e[i];
  }
  // Farbe zurückgenommen (Stefan, 31.12.2026: „dezenter von der Färbung, aber noch mehr 3D"): Bilder etwas entsättigt und heller, der Rand ist kühles Grau statt Blau.
  farbe = mix(vec3(dot(farbe, vec3(.30, .59, .11))), farbe, mix(.86, 1., K)); farbe = mix(farbe, vec3(.955, .97, .99), .06*(1. - K));
  // Körper: Licht von oben links über die ganze Wölbung, unten rechts läuft der Tropfen in den Schatten, dazwischen dunkelt der Rand ringsum ab.
  float licht = dot(n, normalize(vec2(-.55, -.83))), kugel = dot(V, normalize(vec3(-.50, -.72, .62)));
  farbe *= mix(.84 + .27*smoothstep(-.25, .95, kugel), .95 + .08*smoothstep(-.25, .95, kugel), K);
  farbe *= 1. - vec3(.25, .20, .13)*pow(voll, 3.8)*(1. - .55*K);
  farbe = mix(farbe, vec3(.56, .65, .79), rand*(.16 + .22*smoothstep(-.2, -1., licht))*(1. - .7*K));
  // gebündeltes Licht gegenüber der Sonne, innen am Rand entlang
  float bogen = exp(-pow((tief - .30)/.17, 2.))*pow(max(-licht, 0.), 2.2); farbe += vec3(.44, .47, .50)*bogen*(1. - .45*K);
  farbe += vec3(.20, .22, .25)*exp(-pow((tief - .10)/.05, 2.))*pow(max(-licht, 0.), 5.);
  // Spiegelungen: ein weiches Fenster oben links, das sich mit der Wölbung biegt, darin ein scharfer Lichtpunkt, daneben ein kleiner zweiter; ringsum der helle Himmel in der steilen Kante.
  vec2 f0 = V.xy - vec2(-.36, -.50); f0 = vec2(.82*f0.x - .57*f0.y, .57*f0.x + .82*f0.y); f0.y += .55*f0.x*f0.x;
  float fenster = (1. - smoothstep(.35, 1., length(f0/vec2(.50, .25))))*(.42 + .34*smoothstep(.15, -.2, f0.y));
  vec3 H = normalize(normalize(vec3(-.55, -.80, .34)) + vec3(0., 0., 1.)), H2 = normalize(normalize(vec3(-.84, -.42, .3)) + vec3(0., 0., 1.));
  float s1 = max(dot(W, H), 0.), glanz = .16*pow(s1, 22.) + .95*smoothstep(.9945, .9985, s1) + .5*smoothstep(.9975, .9992, max(dot(W, H2), 0.));
  farbe = mix(farbe, vec3(1.), clamp(glanz*(1. - .35*K) + fenster*(1. - glanz)*(1. - .6*K), 0., 1.));
  farbe = mix(farbe, vec3(1.), K*.8*exp(-pow((-a/gl - 1.5)/1.05, 2.))); // klare Linse: eine feine helle Linie innen am Rand
  farbe = mix(farbe, vec3(.93, .96, 1.), .5*exp(-pow((tief - .055)/.045, 2.))*smoothstep(.0, .9, licht));
  float kante = 1. - smoothstep(0., 2.2, -a/gl); farbe = mix(farbe, vec3(.46, .54, .67), kante*.26);
  aus = vec4(min(farbe, 1.)*deck, deck) + grund*(1. - deck);
}`;

const UNI = ["res", "dpr", "t", "k", "ort", "form", "lage", "bild", "wand", "stil"] as const;
/** Ein Tropfen: Mitte und Radius in CSS-Pixeln, `form` Breite/Höhe/Drehung/Spitze, `anteil` 1 Bilder bis 0 Seide, `wx`/`wy` Ort auf der Bilderwand, `felder` wie viele Bilder auf einen Radius kommen. */
export type Tropfen = { x: number; y: number; r: number; phase: number; form: readonly [number, number, number, number]; unruhe: number; sx: number; sy: number; anteil: number; wx: number; wy: number; felder: number; handschuh?: boolean };

export class Tropfenbild {
  private u = {} as Record<(typeof UNI)[number], WebGLUniformLocation | null>;
  private wand: WebGLTexture | null = null;
  private feld = [0, 1, 2, 3].map(() => new Float32Array(HOECHSTENS * 4));
  private constructor(readonly gl: WebGL2RenderingContext, private cv: HTMLCanvasElement, private pr: WebGLProgram) {
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of UNI) this.u[n] = gl.getUniformLocation(pr, n);
  }
  /** `null`: kein WebGL, dann bleiben die Bilder aus dem CSS stehen. */
  static auf(cv: HTMLCanvasElement): Tropfenbild | null {
    const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!gl) return null;
    const pr = gl.createProgram()!;
    for (const [art, text] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(art)!; gl.shaderSource(s, text); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) console.error(gl.getShaderInfoLog(s)); gl.attachShader(pr, s); }
    gl.linkProgram(pr);
    return gl.getProgramParameter(pr, gl.LINK_STATUS) ? new Tropfenbild(gl, cv, pr) : null;
  }
  bilder(img: HTMLImageElement) {
    const { gl } = this;
    if (this.wand) gl.deleteTexture(this.wand);
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.wand = gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  /** Gerechnet wird nur im Rechteck um die Tropfen. */
  malen(tr: Tropfen[], breite: number, hoehe: number, t: number, k: number, stil: readonly (number | undefined)[] = [0, 0]) {
    const { gl, u, cv, feld: [ort, form, lage, bild] } = this, dpr = cv.width / breite;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    ort.fill(0);
    tr.slice(0, HOECHSTENS).forEach((o, i) => {
      if (o.r < 0.5) return;
      ort.set([o.x, o.y, o.r, o.phase], i * 4); form.set(o.form, i * 4); lage.set([o.unruhe, o.sx, o.sy, o.anteil], i * 4); bild.set([o.wx, o.wy, o.felder, o.handschuh ? 1 : 0], i * 4);
      const w = o.r * (1.3 + 0.5 * o.form[3]) * Math.max(o.form[0], o.form[1]) + k * 2.6;
      const bx = w * o.sx, by = w * o.sy;
      x0 = Math.min(x0, o.x - bx); x1 = Math.max(x1, o.x + bx); y0 = Math.min(y0, o.y - by); y1 = Math.max(y1, o.y + by);
    });
    gl.viewport(0, 0, cv.width, cv.height); gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    x0 = Math.max(0, Math.floor(x0 * dpr)); x1 = Math.min(cv.width, Math.ceil(x1 * dpr)); y0 = Math.max(0, Math.floor(y0 * dpr)); y1 = Math.min(cv.height, Math.ceil(y1 * dpr));
    if (x1 <= x0 || y1 <= y0) return;
    gl.enable(gl.SCISSOR_TEST); gl.scissor(x0, cv.height - y1, x1 - x0, y1 - y0);
    gl.useProgram(this.pr);
    gl.uniform2f(u.res, breite, cv.height / dpr); gl.uniform1f(u.dpr, dpr); gl.uniform1f(u.t, t); gl.uniform1f(u.k, k);
    gl.uniform4fv(u.ort, ort); gl.uniform4fv(u.form, form); gl.uniform4fv(u.lage, lage); gl.uniform4fv(u.bild, bild); gl.uniform1i(u.wand, 0); gl.uniform4f(u.stil, stil[0] ?? 0, stil[1] ?? 0, stil[2] ?? 0, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  weg() { this.gl.deleteProgram(this.pr); }
}
