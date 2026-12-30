/**
 * Nello als Seide (Stefan, 30.12.2026, Aufnahme 14:58; Probe auf /neu): eine durchsichtige Scheibe in Hellblau, Dunkelblau und Rosa (im Kopf der Seite fast farblos und in die Fläche geprägt wie das S in der App), die sich
 * in einem unsichtbaren Ball dreht und faltet. Jeder Punkt wird nur gedreht, nie verschoben: der Rand liegt immer auf dem Kreis.
 * Flach ist die Farbe zart, von der Seite gesehen wird sie satt, wie bei echtem Stoff.
 * Dieselbe Rechnung zeichnet den kleinen Nello (NelloSeide) und den großen im Kopf mit den App-Ansichten (Verwandlung).
 */
const NETZ = 110;

const VERT = `#version 300 es
precision highp float;
in vec2 a;
uniform vec2 res, mitte, halb;      // CSS-Pixel; halb: halbe Größe des Behälters
uniform float tropfen; // 0: rund, 1: leicht zum Wassertropfen geformt, oben schmal, unten rund (Stefan, 30.12.2026)
uniform float t, radius, ruhe, auf, wechsel; // wechsel 0 bis 1: eine Falte läuft quer über den Stoff und bringt das nächste Bild mit. ruhe 0: faltet sich frei, 1: atmet nur; auf 0: Kugel, 1: Behälter
uniform vec3 mund; // Sprechen (Stefan, 30.12.2026): x wie sehr der Stoff Lippen formt, y Öffnung, z Breite (spitz bis breit)
uniform vec2 streck; // breit und lang ziehen, für den fallenden Tropfen
uniform vec3 maus; // Ort (y nach oben) und Stärke: die Seide gibt unter der Maus nach und schlägt Wellen
out vec2 m; out vec2 q; out float nz;

vec2 rund(vec2 g){ // Quadrat gleichmäßig auf die Scheibe
  if (abs(g.x) > abs(g.y)) { float w = .785398*g.y/g.x; return g.x*vec2(cos(w), sin(w)); }
  if (g.y == 0.) return vec2(0.);
  float w = .785398*g.x/g.y; return g.y*vec2(sin(w), cos(w));
}
vec3 dreheY(vec3 p, float w){ float c = cos(w), s = sin(w); return vec3(c*p.x + s*p.z, p.y, c*p.z - s*p.x); }
vec3 dreheX(vec3 p, float w){ float c = cos(w), s = sin(w); return vec3(p.x, c*p.y - s*p.z, c*p.z + s*p.y); }
vec3 ort3(vec2 g){
  vec2 s = rund(g);
  float hoch = smoothstep(-.2, 1., s.y);
  vec3 p = vec3(s.x*(1. - tropfen*.42*hoch*hoch), s.y + tropfen*(.22*hoch*hoch - .07), 0.); // oben deutlicher zum Tropfen (Stefan, 30.12.2026, 20 Uhr)
  float frei = 1. - ruhe;
  // Freies Falten: Drehung hängt vom Ort ab, dadurch rollt und verdreht sich der Stoff.
  float w1 = frei*(.55*sin(t*.31) + .95*sin(t*.47 + 1.)*sin(1.5*s.y + t*.6) + .8*sin(t*.23 + 2.)*s.x);
  float w2 = frei*(.5*sin(t*.37 + 4.) + .9*sin(t*.29 + .5)*sin(1.7*s.x - t*.5) + .7*sin(t*.41)*s.y);
  // Ruhig: nur ein Schwingen und eine weiche Falte am Rand.
  w1 += ruhe*(.2*sin(t*.33) + .34*sin(1.8*s.y + t*.3)*s.x*s.x);
  w2 += ruhe*(.17*sin(t*.27 + 1.3) + .5*sin(t*.21 + .6)*smoothstep(.35, 1., abs(s.y))*s.y);
  float lauf = s.x + .16*sin(2.2*s.y + t*.4) - mix(-1.5, 1.5, wechsel);
  w1 += 1.15*sin(3.14159*wechsel)*exp(-lauf*lauf*9.);
  vec2 zm = s - maus.xy; float lm = length(zm), gm = maus.z*exp(-lm*lm*3.4);
  float ring = .30*sin(8.5*lm - t*3.4);
  w1 += gm*(1.1*zm.x + ring*zm.x/(lm + .12)); w2 -= gm*(1.1*zm.y + ring*zm.y/(lm + .12));
  p = dreheX(dreheY(p, w1), w2);
  // Mund: zwei Lippen mit Winkeln links und rechts, oben eine kleine Mulde. Die Öffnung folgt den Silben.
  if (mund.x > 0.) {
    float ex = clamp(abs(s.x), 0., 1.), rand = 1. - .5*pow(ex, 2.2), mulde = 1. - .13*exp(-s.x*s.x*26.)*step(0., s.y);
    vec3 l = vec3(s.x*mund.z, s.y*rand*mulde*(.40 + .52*mund.y) + .035*sin(3.*s.x + t*1.7)*(1. - ex), 0.);
    float roll = .5*sin(2.6*s.y + t*.9)*(1. - ex*.6);
    l = dreheX(dreheY(l, .16*sin(t*.8)), roll*.6);
    p = mix(p, l, mund.x);
  }
  vec2 b = g*halb/radius;
  float welle = .16*sin(1.5*b.x + 1.1*b.y + t*.32 + .8*sin(1.3*b.y - t*.21)) + .1*sin(2.3*b.y - .9*b.x - t*.26);
  return mix(p, vec3(b, welle), auf);
}
void main(){
  vec3 p = ort3(a);
  const float e = .012;
  vec3 n = normalize(cross(ort3(a + vec2(e, 0.)) - ort3(a - vec2(e, 0.)), ort3(a + vec2(0., e)) - ort3(a - vec2(0., e))) + vec3(0., 0., 1e-7));
  m = rund(a); q = a*halb; nz = n.z;
  vec2 px = mitte + p.xy*vec2(1., -1.)*radius*streck;
  gl_Position = vec4(px/res*2. - 1., 0., 1.);
  gl_Position.y *= -1.;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 m; in vec2 q; in float nz; out vec4 o;
uniform sampler2D wand, schirmA, schirmB;
uniform vec2 einzel;  // je Bild: 0 Bilderwand, 1 ein einzelner Bildschirm
uniform vec4 format;  // Bildschirm: halbe Breite, halbe Höhe, Ecke, Rahmen (in Radien)
uniform vec2 halb, bildort;
uniform vec3 mund;
uniform float weite; // wie viel von der Bilderwand zu sehen ist: größer zeigt mehr und kleinere Bilder
uniform float t, radius, auf, bilder, ecke, kraft, wechsel, deck;

// Die Größe der Bildpunkte wird einmal vorab bestimmt. In Verzweigungen geriet sie an der Grenze falsch (feiner gepunkteter Kreis in der Kugel).
vec2 gx, gy;
vec4 hol(sampler2D s, vec2 x, vec2 mass, float unscharf){ float k = exp2(unscharf); return textureGrad(s, x, gx*mass*k, gy*mass*k); }

vec4 schirm(sampler2D s, vec2 x, float unscharf){
  vec2 k = abs(x) - format.xy + format.z;
  float d = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - format.z, f = 1.5/radius + unscharf*.012;
  vec3 c = mix(hol(s, x/format.xy*.5 + .5, .5/format.xy, unscharf).rgb, vec3(.07), smoothstep(-f, f, d)*step(.001, format.w));
  float a = 1. - smoothstep(-f, f, d - format.w);
  float schatten = .2*exp(-max(d - format.w, 0.)*16.)*(1. - a);
  return vec4(c*a + vec3(.2, .15, .1)*schatten, a + schatten);
}
float vorn; // 0: altes Bild, 1: neues Bild
vec4 bild(vec2 x, float unscharf){
  vec4 w = hol(wand, bildort + x*radius*weite/vec2(1440., 900.), radius*weite/vec2(1440., 900.), unscharf);
  vec4 a = einzel.x > .5 ? schirm(schirmA, x, unscharf) : w;
  if (vorn <= 0.) return a;
  vec4 b = einzel.y > .5 ? schirm(schirmB, x, unscharf) : w;
  return mix(a, b, vorn);
}

void main(){
  float r = length(m);
  gx = dFdx(m); gy = dFdy(m); gx = gx/max(1., length(gx)*12.); gy = gy/max(1., length(gy)*12.);
  // Farbband quer über den Stoff, nur Blau: Hellblau, Blau, Dunkelblau, Eisblau. Kein Rosa mehr (Stefan, 30.12.2026: "will diese Farbkombi nicht"). Es wandert und dreht langsam.
  float d = .25*sin(t*.13);
  float x = dot(m, vec2(cos(d), sin(d))), y = dot(m, vec2(-sin(d), cos(d)));
  float u = x + .2*sin(1.9*y + t*.27) + .14*sin(t*.19 + 1.);
  // Beim Sprechen legt sich das Band quer: hell die Lippen, dazwischen die dunkle Falte.
  u = mix(u, -m.y*(1.25 - .45*mund.y) + .1*sin(2.4*m.x + t*.9) + .06, mund.x);
  vec3 c = mix(vec3(.36, .74, 1.), vec3(.16, .50, .98), smoothstep(-.24, .04, u));
  c = mix(c, vec3(.07, .20, .68), smoothstep(-.04, .13, u));
  c = mix(c, vec3(.45, .62, .98), smoothstep(.15, .36, u));
  c = mix(c, vec3(.78, .88, 1.), smoothstep(.32, .64, u));
  float dichte = .05 + .3*exp(-pow((u + .2)/.36, 2.)) + .42*exp(-pow((u - .12)/.17, 2.)) + .17*smoothstep(.1, .6, u);
  dichte *= mix(1., .72 + .28*sin(1.4*y - t*.2), .8);
  // Als Behälter hinter der App: neutrales, zartes Grau mit ruhigem Schimmer, ohne Blau und Rosa (Stefan, 30.12.2026: "will diese Farbkombi nicht"). Die Farbe weicht früh, damit auf dem Weg dorthin nichts bunt aufblitzt.
  float flach = smoothstep(.35, .95, auf), weit = smoothstep(-1.1, 1.1, m.x + .3*m.y + .1*sin(1.6*m.y + t*.2));
  // Als Behälter hinter der App jetzt wie Nellos Orbit unten rechts: helles Blau mit der Seidenfalte (Stefan, 30.12.2026, 20 Uhr), kein Grau mehr.
  c = mix(c, mix(vec3(.80, .89, 1.), vec3(.975, .985, 1.), weit), smoothstep(.12, .55, auf)); // weiß und ganz helles Blau, die Wellen tragen die Fläche (Stefan, 30.12.2026, Mitternacht: "das Blau gefällt mir gar nicht")
  dichte = mix(dichte, .7 + .04*sin(1.4*y - t*.2), flach);
  float dicke = min(1./max(abs(nz), .1), 7.);
  float s = 1. - exp(-dichte*kraft*(.55*dicke + .45*dicke*dicke*.5 + .25)*mix(1., 1.25, auf));
  // Haarfeine Lichtkante, damit der Rand auf Weiß steht.
  s = max(s, .2*smoothstep(.985, .998, r)*(1. - auf)*(1. - bilder));
  vec4 f = vec4(c*s, s);

  float lauf = m.x + .16*sin(2.2*m.y + t*.4) - mix(-1.5, 1.5, wechsel), welle = sin(3.14159*wechsel)*exp(-lauf*lauf*9.);
  vorn = wechsel <= 0. ? 0. : 1. - smoothstep(-.07, .07, lauf);
  if (bilder > 0.) {
    // Linse: zum Rand läuft das Bild weiter und zerlegt sich in die drei Farben der Seide.
    float e = clamp(r, 0., 1.), b = smoothstep(.5, 1.05, e); b = b*b*b;
    vec2 v = vec2(m.x - .22*welle*sign(lauf)*(1. - exp(-abs(lauf)*8.)), -m.y);
    vec3 farbe = vec3(0.); float deckung = 0.;
    float korn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233)))*43758.5453);
    if (b < .004) { vec4 z = bild(v*(1. + .05*b), 0.); farbe = z.rgb; deckung = z.a; }
    else {
      vec3 g = vec3(0.);
      for (int i = 0; i < 9; i++) {
        float k = (float(i) + korn)/9.;
        vec3 w = clamp(vec3(1.5 - abs(4.*k - 1.), 1.5 - abs(4.*k - 2.), 1.5 - abs(4.*k - 3.)), 0., 1.);
        vec4 z = bild(v*(1. + b*mix(.1, .17, k)), b*.45); // flacher und ruhiger: kaum Wölbung, nur ein Hauch Farbsaum (Stefan, 31.12.2026: "mehr 2D, mehr eingebettet")
        farbe += (z.rgb + (1. - z.a)*vec3(1.))*w; g += w; deckung += z.a/9.;
      }
      farbe = max(farbe/g - (1. - deckung), 0.);
    }
    float einer = mix(einzel.x, einzel.y, vorn);
    float da = bilder*(1. - smoothstep(mix(.8, .95, einer), mix(.985, 1., einer), e))*smoothstep(.06, .3, abs(nz)); // Bilder bis an den Rand, keine leere Stelle oben
    farbe *= da; deckung *= da;
    // Der Stoff liegt hauchdünn über den Bildern, in den Falten kräftig.
    // In die Fläche geprägt wie das S in der App (Stefan, 30.12.2026; iOS Pressed): fast farblos, innen ein weicher Schatten von oben, unten eine helle Kante.
    float glasig = 1. - smoothstep(.2, .7, auf);
    vec3 cg = mix(c, mix(vec3(.955, .972, 1.), vec3(.80, .885, 1.), smoothstep(-1., 1., m.y)), .97*glasig); // kein Grau mehr zwischen den Bildern (Stefan: "eingebettet weiß alles")
    float ueber = s*mix(1., mix(.34, .1, einer), deckung*smoothstep(.45, .95, abs(nz)))*mix(1., .2, glasig);
    f = vec4(cg*ueber + farbe*(1. - ueber), ueber + deckung*(1. - ueber));
  }
  // Im Kopf der Seite: weiß in die Fläche geprägt wie das S beim Anmelden in der App (iOS Pressed in SunkIcon.swift; Stefan, 30.12.2026: "weiß embedded").
  // Wie dort drei Lagen: unten eine weiße Kante (die Form, nach unten geschoben), darauf der fast weiße Körper (oben F1F1F2, unten FCFCFC), darin ein weicher Schatten von oben.
  float klar = bilder*(1. - smoothstep(.2, .7, auf));
  if (klar > 0.) {
    const float tief = .03;                                   // Tiefe der Prägung in Radien
    vec2 zf = vec2(-.3, 1.)*tief;                             // die Form sitzt oben links, unten rechts bleibt die Kante frei
    float df = length(m - zf) - (1. - 1.044*tief - .006), aa = max(fwidth(df), .0015);
    float form = 1. - smoothstep(-aa, aa, df);
    vec3 koerper = mix(vec3(.955, .972, 1.), vec3(.80, .885, 1.), smoothstep(-1., 1., m.y + .25*m.x*m.x)); // hellblau wie der Himmel im Kopf, oben kräftiger: die Kugel sinkt in den Grund (Stefan, 31.12.2026)   // weiß wie der Grund der Seite
    vec4 g = f;                                               // kein eigener Körper mehr: zwischen den Bildern scheint derselbe Himmel wie hinter dem Tropfen (Stefan, 31.12.2026, 10 Uhr)                // Bilder und Stoff liegen auf dem Körper
    // Schatten innen: dunkel, wo die nach unten rechts geschobene Form nicht hinreicht, weich auslaufend.
    float ds = (1. - 1.044*tief) - length(m - zf - vec2(.45, -1.5)*tief*1.7);
    // Kein dunkler Schatten (Stefan, 30.12.2026, 18:30: "gesamt einbetten, kein schwarzer Schatten darin"): nur ein Hauch kühler Ton an der oberen Kante, den Rest macht das Licht.
    float schatten = .045*(1. - smoothstep(-.05, .1, ds)) + .012*(1. - smoothstep(-.02, .4, ds));
    float sh = min(schatten*2.2, 1.); g = g*(1. - sh) + vec4(vec3(.52, .66, .94)*sh, sh); // nur ein Hauch Blau innen an der oberen Kante hält die Form
    // Ein ruhiges Licht wandert ab und zu quer darüber (in der App "sweep": im Hellen ein Hauch Dunkel).
    float zug = fract(t/7.), wo = mix(-1.9, 1.9, smoothstep(0., .42, zug));
    g.rgb *= 1. - .02*exp(-pow((dot(m, vec2(.927, .375)) - wo)/.3, 2.));
    float kante = (1. - form)*(1. - smoothstep(.985, .999, r));  // weiße Kante unten, zum Rand des Netzes weich
    g = g*form;                                              // kein weißer Rand
    f = mix(f, g, klar);
  }
  // Ecken des Behälters
  vec2 k = abs(q) - halb + ecke;
  float sd = length(max(k, 0.)) + min(max(k.x, k.y), 0.) - ecke;
  o = f*mix(1., 1. - smoothstep(-.8, .4, sd), smoothstep(.6, .95, auf))*deck;
}`;

const UNI = ["res", "mitte", "halb", "t", "radius", "ruhe", "auf", "wand", "bildort", "bilder", "ecke", "kraft", "wechsel", "tropfen", "schirmA", "schirmB", "einzel", "format", "maus", "weite", "mund", "deck", "streck"] as const;
export type SeideStand = {
  /** Mitte in CSS-Pixeln ab links oben der Fläche. */
  x: number; y: number; radius: number; t: number;
  ruhe?: number; auf?: number; tropfen?: number; halbB?: number; halbH?: number; ecke?: number;
  bilder?: number; bildX?: number; bildY?: number; kraft?: number; weite?: number;
  /** Bildnummern: 0 ist die Wand, alles andere ein mit `bild` geladener Bildschirm. */
  von?: number; zu?: number; wechsel?: number; format?: [number, number, number, number];
  /** Maus in Radien, y nach oben, dazu Stärke 0 bis 1. */
  maus?: [number, number, number];
  /** Sprechen: wie sehr der Stoff Lippen formt, Öffnung 0 bis 1, Breite um 1. */
  mund?: [number, number, number];
  /** Deckkraft 0 bis 1 und Streckung in Breite und Höhe. */
  deck?: number; streck?: [number, number];
};

export class Seide {
  private u = {} as Record<(typeof UNI)[number], WebGLUniformLocation | null>;
  private pr: WebGLProgram;
  private n: number;
  private bilder = new Map<number, WebGLTexture>();
  private constructor(readonly gl: WebGL2RenderingContext, private cv: HTMLCanvasElement, pr: WebGLProgram) {
    this.pr = pr;
    gl.useProgram(pr);
    const p: number[] = [], i: number[] = [];
    for (let y = 0; y <= NETZ; y++) for (let x = 0; x <= NETZ; x++) p.push((x / NETZ) * 2 - 1, (y / NETZ) * 2 - 1);
    for (let y = 0; y < NETZ; y++) for (let x = 0; x < NETZ; x++) { const k = y * (NETZ + 1) + x; i.push(k, k + 1, k + NETZ + 1, k + 1, k + NETZ + 2, k + NETZ + 1); }
    this.n = i.length;
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(i), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const k of UNI) this.u[k] = gl.getUniformLocation(pr, k);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.enable(gl.CULL_FACE);
    // Leeres Bild, solange keine Wand geladen ist.
    for (const [i, k] of (["wand", "schirmA", "schirmB"] as const).entries()) {
      gl.uniform1i(this.u[k], i);
      gl.activeTexture(gl.TEXTURE0 + i);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
    }
  }
  /** `null`: kein WebGL, dann bleibt der Verlauf aus dem CSS stehen. */
  static auf(cv: HTMLCanvasElement): Seide | null {
    const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: true });
    if (!gl) return null;
    const teil = (art: number, text: string) => { const s = gl.createShader(art)!; gl.shaderSource(s, text); gl.compileShader(s); return s; };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, teil(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, teil(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { if (!gl.isContextLost()) console.error(gl.getProgramInfoLog(pr)); return null; }
    return new Seide(gl, cv, pr);
  }
  hat(nr: number) { return this.bilder.has(nr); }
  /** Nummer 0 ist die Bilderwand (kachelt), ab 1 einzelne Bildschirme. */
  bild(nr: number, img: HTMLImageElement) {
    const gl = this.gl, tex = gl.createTexture()!;
    this.bilder.set(nr, tex);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    if (nr) { gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  /** `feld`: nur unten links dieses Quadrat bemalen (Bildpunkte), für die gemeinsame Fläche der kleinen Nellos. */
  malen(s: SeideStand, breite: number, hoehe: number, feld?: number, dazu = false) {
    const { gl, u, cv } = this;
    gl.useProgram(this.pr);
    gl.viewport(0, 0, feld ?? cv.width, feld ?? cv.height);
    if (!dazu) { gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } // `dazu`: ein weiterer Tropfen auf derselben Fläche
    gl.uniform2f(u.res, breite, hoehe);
    gl.uniform2f(u.mitte, s.x, s.y);
    gl.uniform2f(u.halb, s.halbB ?? s.radius, s.halbH ?? s.radius);
    gl.uniform2f(u.bildort, s.bildX ?? 0, s.bildY ?? 0);
    gl.uniform1f(u.weite, s.weite ?? 1);
    gl.uniform1f(u.t, s.t);
    gl.uniform1f(u.radius, s.radius);
    gl.uniform1f(u.deck, s.deck ?? 1);
    gl.uniform2fv(u.streck, s.streck ?? [1, 1]);
    gl.uniform1f(u.ruhe, s.ruhe ?? 0);
    gl.uniform1f(u.tropfen, s.tropfen ?? 0);
    gl.uniform1f(u.auf, s.auf ?? 0);
    gl.uniform1f(u.bilder, s.bilder ?? 0);
    gl.uniform1f(u.ecke, s.ecke ?? 0);
    gl.uniform1f(u.kraft, s.kraft ?? 1);
    gl.uniform1f(u.wechsel, s.wechsel ?? 0);
    gl.uniform2f(u.einzel, s.von ? 1 : 0, s.zu ? 1 : 0);
    gl.uniform3fv(u.maus, s.maus ?? [0, 0, 0]);
    gl.uniform3fv(u.mund, s.mund ?? [0, 0, 1]);
    gl.uniform4fv(u.format, s.format ?? [1, 1, 0, 0]);
    for (const [i, nr] of [0, s.von ?? 0, s.zu ?? 0].entries()) {
      const tex = this.bilder.get(nr);
      if (tex) { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, tex); }
    }
    // Erst was hinten liegt, dann was vorne liegt: so stimmen die Falten.
    for (const seite of [gl.FRONT, gl.BACK]) { gl.cullFace(seite); gl.drawElements(gl.TRIANGLES, this.n, gl.UNSIGNED_SHORT, 0); }
  }
  weg() { this.gl.deleteProgram(this.pr); }
}
