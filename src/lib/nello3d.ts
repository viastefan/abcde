/**
 * Nello als echte 3D-Figur (Stefan, 31.12.2026: "bewegen live 3d animieren"). Das Netz ist aus seinen freigestellten Bildern aufgeblasen (scripts/nello-netz.py),
 * der Plüsch darauf ist das Bild selbst. Er dreht sich, lehnt sich, federt und winkt; die Arme schwingen nach wie weicher Stoff. Er hat zwei Augen und nie einen Mund.
 */
const VERT = `#version 300 es
precision highp float;
in vec3 p; in vec2 u; in vec3 n; in vec3 g3;
uniform vec2 mitte;           // Mitte der Figur in Bildpunkten
uniform vec3 knoten[3];       // Gelenke im Stoff: Ort und Winkel, g3 sagt je Punkt, wie stark er mitgeht
uniform vec2 halb;            // halbe Fläche in Figurhöhen
uniform vec4 dreh;            // Drehung, Verdrehung oben gegen unten, Nicken, Neigung
uniform vec3 fort;            // seitlich, hoch, Stauchen
uniform vec4 gelenk;          // Schulter x y z in Bildpunkten, Winkel
uniform vec4 schub;           // Ort der Schulter gegen das Bild verschoben; w: die Hand rollt um ihre Längsachse, hängend zeigt der Daumen zum Körper
out vec2 uv, bild; out vec3 N, N0; out float tiefe;
vec3 dreheY(vec3 v, float w){ float c = cos(w), s = sin(w); return vec3(c*v.x + s*v.z, v.y, c*v.z - s*v.x); }
vec3 dreheX(vec3 v, float w){ float c = cos(w), s = sin(w); return vec3(v.x, c*v.y - s*v.z, c*v.z + s*v.y); }
vec3 dreheZ(vec3 v, float w){ float c = cos(w), s = sin(w); return vec3(c*v.x - s*v.y, s*v.x + c*v.y, v.z); }
vec3 rolle(vec3 v, float w){ vec3 k = vec3(.66, .751, 0.); float c = cos(w); return v*c + cross(k, v)*sin(w) + k*dot(k, v)*(1. - c); }
void main(){
  vec3 m = vec3(p.x, -p.y, p.z), a = vec3(n.x, -n.y, n.z);
  N0 = a;
  for (int i = 0; i < 3; i++) if (g3[i] > 0.) { vec3 k = vec3(knoten[i].x, -knoten[i].y, 0.); m = dreheZ(m - k, knoten[i].z*g3[i]) + k; a = dreheZ(a, knoten[i].z*g3[i]); }
  vec3 g = vec3(gelenk.x, -gelenk.y, 0.);
  m = dreheZ(rolle(m - g, schub.w), gelenk.w) + g + vec3(schub.x, -schub.y, schub.z + gelenk.z); a = dreheZ(rolle(a, schub.w), gelenk.w);
  vec3 q = vec3(m.x - mitte.x, m.y + mitte.y, m.z)/1100.;
  float hoch = q.y + .5;
  q.y = -.5 + hoch*(1. + fort.z); q.xz *= 1. - .55*fort.z*(1.2 - hoch*.4);
  float w = dreh.x + dreh.y*(hoch - .45);
  q = dreheY(q, w); a = dreheY(a, w);
  q.y += .5; q = dreheX(dreheZ(q, dreh.w*(.45 + .75*hoch)), dreh.z); q.y -= .5; a = dreheX(dreheZ(a, dreh.w*(.45 + .75*hoch)), dreh.z);
  q.xy += fort.xy;
  N = a; uv = u; bild = p.xy; tiefe = abs(p.z);
  float fern = 4.6/(4.6 - q.z);
  gl_Position = vec4(q.xy*fern/halb, -q.z*.5, 1.);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 uv, bild; in vec3 N, N0; in float tiefe;
uniform sampler2D stoff;
uniform vec2 mass; uniform float arm; uniform vec4 blick; // Blickrichtung x y, Lid 0 bis 1, Augen: 0 keine, 1 gezeichnet, 2 im Bild
uniform vec4 augen, lid; // beide Augen im Bild (Mitten), halbe Größe, Neigung
out vec4 f;
float ecke(vec2 d, vec2 h, float r){ vec2 q = abs(d) - h + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main(){
  vec4 c = texture(stoff, uv/mass); if (blick.w > 1.5 && c.a < .45) discard;
  if (blick.w > 1.5 && blick.z < .97) for (int i = 0; i < 2; i++) { // Blinzeln bei den verkleideten Nellos: der Plüsch von oben und unten wächst über das Auge aus dem Bild
    vec2 m = i == 0 ? augen.xy : augen.zw, d = uv - m; float cw = cos(lid.z), sw = sin(lid.z); d = vec2(cw*d.x + sw*d.y, cw*d.y - sw*d.x);
    float zu = max(blick.z, .07)*lid.y, r = lid.y + 11.; mat2 z = mat2(cw, sw, -sw, cw);
    float w = (1. - smoothstep(lid.x + 2., lid.x + 8., abs(d.x)))*(1. - smoothstep(lid.y + 3., lid.y + 10., abs(d.y)))*smoothstep(zu - 1., zu + 1.5, abs(d.y));
    if (w > 0.) c = mix(c, mix(textureLod(stoff, (m + z*vec2(d.x, -r - (d.y + r)*.12))/mass, 1.5), textureLod(stoff, (m + z*vec2(d.x, r + (r - d.y)*.12))/mass, 1.5), smoothstep(-r, r, d.y)), w);
  }
  vec3 n = normalize(N), o = normalize(vec3(N0.xy, abs(N0.z)));
  // Die Seitenwand hat kein eigenes Bild: dort zog sich die Randfarbe zu Streifen (Stefan, 31.12.2026, 21:42). Dreht sie sich nach vorn, läuft der Stoff mit der Tiefe nach innen weiter.
  float wand = arm > .5 ? 0. : smoothstep(.04, .34, n.z - o.z)*(1. - smoothstep(.45, .85, o.z));
  if (wand > 0.) {
    vec2 weg = -N0.xy*vec2(1., -1.)/max(length(N0.xy), .001); vec4 c2 = vec4(0.); float hinein = 78.*(1. - exp(-tiefe/62.)); // höchstens 78 Punkte weit, sonst holt die Seite Kragen und Tasche von vorn
    vec2 gx = (dFdx(bild) + dFdx(hinein)*weg)/mass, gy = (dFdy(bild) + dFdy(hinein)*weg)/mass, ort = uv;
    for (int i = 0; i < 3; i++) if (c2.a < .9) { ort = uv + weg*(14. + 26.*float(i) + hinein); c2 = textureGrad(stoff, ort/mass, gx, gy); }
    if (blick.w > 1.5) for (int i = 0; i < 2; i++) { // die Augen gehören nach vorn, nie ein zweites Mal auf die Seite
      vec2 d = abs(ort - (i == 0 ? augen.xy : augen.zw)); float w = (1. - smoothstep(lid.x + 8., lid.x + 34., d.x))*(1. - smoothstep(lid.y + 8., lid.y + 34., d.y));
      if (w > 0.) c2 = mix(c2, textureGrad(stoff, (ort - vec2(0., lid.y*2. + 46.))/mass, gx, gy), w);
    }
    if (c2.a > .5) c = mix(c, c2, wand);
  }
  vec3 farbe = c.rgb/max(c.a, .02);
  vec3 mittel = textureLod(stoff, vec2(.5), 12.).rgb; farbe = mix(vec3(.925, .945, .972), farbe, step(.02, max(mittel.r, max(mittel.g, mittel.b)))); // Ist schon der Mittelwert des ganzen Stoffs schwarz, ist er am Gerät verloren: dann weißer Plüsch, niemals Schwarz (Stefan, 01.01.2027)
  vec3 L = normalize(vec3(-.42, .72, .55));
  if (arm > .5) { // der Arm dreht sich weit: das Licht aus dem Bild herausrechnen und neu setzen, die Faser bleibt
    vec4 w = textureLod(stoff, uv/mass, 4.6); vec3 faser = farbe/(w.rgb/max(w.a, .02));
    float hell = smoothstep(-.75, .8, n.y*.85 - n.x*.18 + n.z*.12);
    farbe = faser*mix(vec3(.665, .785, .905), vec3(.945, .95, .965), hell)*(.84 + .16*max(n.z, 0.));
  } else {
    float d = dot(n, L) - dot(o, L);
    farbe *= 1. + (d > 0. ? .1 : .46)*d;
    float seite = smoothstep(.2, .75, n.z - o.z); // was vorher Rand war und sich nach vorn dreht: die Seitenwand, im Bild hellblau
    farbe = mix(farbe, farbe*vec3(.86, .915, .975), seite);
  }
  float rand = pow(1. - max(n.z, 0.), 3.) - pow(1. - o.z, 3.);
  farbe = mix(farbe, farbe*vec3(.62, .77, .98), clamp(rand, 0., 1.)*.7);
  if (blick.w > .5 && blick.w < 1.5 && N0.z > 0.) {
    vec2 h = vec2(27., 68.*max(blick.z, .07)); float d = min(ecke(bild - vec2(315., 360.) - blick.xy, h, min(15., h.y)), ecke(bild - vec2(449.5, 359.5) - blick.xy, h, min(15., h.y)));
    float e = fwidth(d) + .6;
    farbe *= 1. - .2*exp(-max(d, 0.)*.16);
    farbe = mix(farbe, vec3(.052, .054, .064) + .05*max(dot(n, normalize(vec3(-.3, .5, .9))), 0.)*(.6 + .8*fract(sin(dot(floor(bild/2.4), vec2(12.98, 78.23)))*43758.5)), 1. - smoothstep(-e, e, d));
  }
  f = vec4(farbe, 1.);
}`;

/** Wer auftreten kann. Weiß ist Nello selbst, die anderen vier sind Stefans verkleidete Nellos (31.12.2026). Maße in Bildpunkten der Datei. */
export type Wer = "weiss" | "anzug" | "hut" | "schuerze" | "wagen" | "sicher";
type Gelenk = { o: [number, number]; r: [number, number]; breit: number };
type Kostuem = { mitte: [number, number]; augen: [number, number, number, number]; lid: [number, number, number]; g: Gelenk[] };
const KOSTUEM: Record<Exclude<Wer, "weiss">, Kostuem> = {
  anzug: { mitte: [564, 565], augen: [445, 363, 583, 363], lid: [30, 75, 0], g: [{ o: [266, 531], r: [-0.95, -0.3], breit: 180 }] },
  sicher: { mitte: [564, 609], augen: [445, 407, 583, 407], lid: [30, 75, 0], g: [{ o: [266, 575], r: [-0.95, -0.3], breit: 180 }] }, // Kappe und Abzeichen: scripts/neu/nello-sicher.py
  hut: { mitte: [520, 561], augen: [467, 411, 584, 434], lid: [31, 66, 0.17], g: [{ o: [243, 481], r: [-0.93, -0.36], breit: 100 }, { o: [827, 654], r: [0.85, 0.53], breit: 100 }, { o: [176, 874], r: [-0.99, 0.1], breit: 118 }] },
  schuerze: { mitte: [420, 507], augen: [322, 323, 435, 323], lid: [25, 64, 0], g: [{ o: [663, 474], r: [0.97, -0.25], breit: 180 }] },
  wagen: { mitte: [571, 561], augen: [246, 357, 358, 356], lid: [25, 64, 0], g: [{ o: [930, 606], r: [0.2, -0.98], breit: 150 }, { o: [102, 504], r: [-0.7, 0.7], breit: 70 }] },
};
const weich = (a: number, b: number, x: number) => { const v = Math.min(1, Math.max(0, (x - a) / (b - a))); return v * v * (3 - 2 * v); };

export type Haltung = { dreh: number; twist: number; nick: number; neig: number; x: number; y: number; stauch: number; armL: number; armR: number; wink: number; blickX: number; blickY: number; lid: number; /** Winkel der bis zu drei Gelenke im Stoff */ g?: [number, number, number] };
type Teil = { vao: WebGLVertexArrayObject; zahl: number };

/** Netz lesen, Rückseite spiegeln, weiche Normalen rechnen. */
function lesen(b: ArrayBuffer, gelenke: Gelenk[] = []) {
  const teile: { p: Float32Array; i: Uint16Array }[] = []; let o = 0;
  while (o < b.byteLength) {
    const [np, naht, nt] = new Uint16Array(b, o, 3); o += 6;
    const roh = new Int16Array(b, o, np * 5); o += np * 10; const ecken = new Uint16Array(b, o, nt * 3); o += nt * 6;
    const n = np * 2 - naht, p = new Float32Array(n * 11), i = new Uint16Array(nt * 6), hinten = (k: number) => (k < naht ? k : k + np - naht);
    for (let k = 0; k < np; k++) {
      const v = roh.subarray(k * 5, k * 5 + 5);
      const x = v[0] / 16, y = v[1] / 16, w = [0, 0, 0];
      gelenke.forEach((g, j) => { const dx = x - g.o[0], dy = y - g.o[1], l = dx * g.r[0] + dy * g.r[1], q = Math.abs(dy * g.r[0] - dx * g.r[1]); w[j] = weich(-34, 46, l) * (1 - weich(g.breit, g.breit * 1.4, q)); });
      p.set([x, y, v[2] / 16, v[3] / 16, v[4] / 16, 0, 0, 0, ...w], k * 11);
      if (k >= naht) p.set([x, y, -v[2] / 18, v[3] / 16, v[4] / 16, 0, 0, 0, ...w], hinten(k) * 11);
    }
    for (let t = 0; t < nt; t++) { const [a, c, d] = ecken.subarray(t * 3, t * 3 + 3); i.set([a, c, d, hinten(a), hinten(d), hinten(c)], t * 6); }
    for (let t = 0; t < i.length; t += 3) {
      const [a, c, d] = [i[t] * 11, i[t + 1] * 11, i[t + 2] * 11], x1 = p[c] - p[a], y1 = p[c + 1] - p[a + 1], z1 = p[c + 2] - p[a + 2], x2 = p[d] - p[a], y2 = p[d + 1] - p[a + 1], z2 = p[d + 2] - p[a + 2];
      const nx = y1 * z2 - z1 * y2, ny = z1 * x2 - x1 * z2, nz = x1 * y2 - y1 * x2;
      for (const e of [a, c, d]) { p[e + 5] -= nx; p[e + 6] -= ny; p[e + 7] -= nz; }
    }
    for (let k = 0; k < p.length; k += 11) { const l = Math.hypot(p[k + 5], p[k + 6], p[k + 7]) || 1; p[k + 5] /= l; p[k + 6] /= l; p[k + 7] /= l; }
    teile.push({ p, i });
  }
  return teile;
}

const netze = new Map<string, Promise<ArrayBuffer>>();
const holen = (n: string) => { let p = netze.get(n); if (!p) { p = fetch(`/media/nello/${n}.bin`).then((r) => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }); p.catch(() => netze.delete(n)); netze.set(n, p); } return p; };
const lade = (n: string) => new Promise<HTMLImageElement>((ja, nein) => { const b = new Image(); b.onload = () => (b.decode ? b.decode().then(() => ja(b), () => ja(b)) : ja(b)); b.onerror = nein; b.src = `/media/nello/${n}.webp`; });

/** Kleine Zeichenmaschine für eine Leinwand. `halb`: halbe Breite und Höhe der Leinwand in Figurhöhen. */
export async function nello3d(c: HTMLCanvasElement, halb: [number, number]) {
  const gl = c.getContext("webgl2", { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: "low-power" });
  if (!gl) return null;
  const bau = (art: number, q: string) => { const s = gl.createShader(art)!; gl.shaderSource(s, q); gl.compileShader(s); return s; };
  const pr = gl.createProgram()!; gl.attachShader(pr, bau(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, bau(gl.FRAGMENT_SHADER, FRAG));
  ["p", "u", "n", "g3"].forEach((n, i) => gl.bindAttribLocation(pr, i, n)); gl.linkProgram(pr);
  if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.warn("Nello:", gl.getProgramInfoLog(pr)); return null; }
  gl.useProgram(pr); const ort = (n: string) => gl.getUniformLocation(pr, n), O = Object.fromEntries(["halb", "dreh", "fort", "gelenk", "schub", "stoff", "mass", "arm", "blick", "mitte", "knoten", "augen", "lid"].map((n) => [n, ort(n)]));
  /** Plüsch im gelesenen Ausschnitt? Gefragt ist nur Blau über 70: das hat auch der marmorierte Nello, ein schwarzer samt Augen nie. */
  const plueschig = (x: number, y: number, b: number, h: number) => { const q = new Uint8Array(b * h * 4); gl.readPixels(x, y, b, h, gl.RGBA, gl.UNSIGNED_BYTE, q); for (let i = 0; i < q.length; i += 4) if (q[i + 2] > 70) return true; return false; };
  /** Liest eine verkleinerte Stufe des gebundenen Stoffs zurück: prüft Bild und Stufen in einem. */
  const angekommen = (t: WebGLTexture, b: number, h: number, stufe = 3) => {
    const fb = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, stufe);
    const ja = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE && plueschig(0, 0, b >> stufe, h >> stufe);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); return ja;
  };
  const alsStoff = (b: HTMLImageElement) => {
    const t = gl.createTexture()!; gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, b); gl.generateMipmap(gl.TEXTURE_2D);
    // Am iPhone kam der große Stoff einmal leer an, Nello stand schwarz da (Stefan, 01.01.2027). Darum nachsehen; ist er leer, die Bildpunkte selbst lesen und übergeben.
    if (!angekommen(t, b.naturalWidth, b.naturalHeight)) {
      const z = document.createElement("canvas"); z.width = b.naturalWidth; z.height = b.naturalHeight; const x = z.getContext("2d", { willReadFrequently: true })!; x.drawImage(b, 0, 0);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, z.width, z.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(x.getImageData(0, 0, z.width, z.height).data.buffer)); gl.generateMipmap(gl.TEXTURE_2D); z.width = z.height = 0;
      if (!angekommen(t, b.naturalWidth, b.naturalHeight)) { gl.deleteTexture(t); throw new Error("Stoff leer"); }
    }
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return { t, b: b.naturalWidth, h: b.naturalHeight };
  };
  const alsTeil = ({ p, i }: { p: Float32Array; i: Uint16Array }): Teil => {
    const vao = gl.createVertexArray()!; gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, p, gl.STATIC_DRAW); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, i, gl.STATIC_DRAW);
    [[3, 0], [2, 12], [3, 20], [3, 32]].forEach(([n, ab], k) => { gl.enableVertexAttribArray(k); gl.vertexAttribPointer(k, n, gl.FLOAT, false, 44, ab); });
    return { vao, zahl: i.length };
  };
  const fertig = new Map<Wer, { teile: Teil[]; stoffe: ReturnType<typeof alsStoff>[] }>();
  /** Holt Netz und Bild einer Figur, einmal je Leinwand. */
  const laden = async (w: Wer) => {
    if (fertig.has(w)) return true;
    const [netz, ...bilder] = await Promise.all([holen(w === "weiss" ? "netz" : w), ...(w === "weiss" ? ["koerper", "hand"] : [w]).map(lade)]);
    if (gl.isContextLost()) return false;
    if (!fertig.has(w)) fertig.set(w, { teile: lesen(netz, w === "weiss" ? [] : KOSTUEM[w].g).map(alsTeil), stoffe: bilder.map(alsStoff) });
    return true;
  };
  gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CCW); gl.clearColor(0, 0, 0, 0); gl.uniform2f(O.halb, halb[0], halb[1]); gl.uniform1i(O.stoff, 0);
  const teil = (x: Teil, s: { t: WebGLTexture; b: number; h: number }, arm: boolean, gelenk: number[], schub: number[], blick: number[]) => {
    gl.bindTexture(gl.TEXTURE_2D, s.t); gl.uniform2f(O.mass, s.b, s.h); gl.uniform1f(O.arm, arm ? 1 : 0);
    gl.uniform4fv(O.gelenk, gelenk); gl.uniform4fv(O.schub, schub); gl.uniform4fv(O.blick, blick); gl.bindVertexArray(x.vao); gl.drawElements(gl.TRIANGLES, x.zahl, gl.UNSIGNED_SHORT, 0);
  };
  const NULL4 = [0, 0, 0, 0];
  return {
    gl, laden, hat: (w: Wer) => fertig.has(w),
    /** Sind die Stoffe noch da? Gleich nach dem Malen auch fragen: Ist Nello wirklich zu sehen, mit hellem Plüsch? Gelesen wird nur der Kopf: die Hand hat einen eigenen Stoff und wäre auch dann hell, wenn der Körper schwarz ist. */
    hell: (wer: Wer) => (fertig.get(wer)?.stoffe ?? []).every((s) => angekommen(s.t, s.b, s.h, 5)) && [0.56, 0.62, 0.68].some((y) => plueschig(Math.round(c.width * 0.22), Math.round(c.height * y), Math.round(c.width * 0.4), 2)),
    malen(h: Haltung, wer: Wer = "weiss") {
      const f = fertig.get(wer); if (!f) return;
      gl.viewport(0, 0, c.width, c.height); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(O.dreh, h.dreh, h.twist, h.nick, h.neig); gl.uniform3f(O.fort, h.x, h.y, h.stauch);
      if (wer !== "weiss") {
        const k = KOSTUEM[wer], w = h.g ?? [0, 0, 0];
        gl.uniform2fv(O.mitte, k.mitte); gl.uniform4fv(O.augen, k.augen); gl.uniform4f(O.lid, ...k.lid, 0); gl.uniform3fv(O.knoten, [0, 1, 2].flatMap((i) => [...(k.g[i]?.o ?? [0, 0]), w[i]]));
        teil(f.teile[0], f.stoffe[0], false, NULL4, NULL4, [0, 0, h.lid, 2]); return;
      }
      gl.uniform2f(O.mitte, 454, 550);
      teil(f.teile[0], f.stoffe[0], false, NULL4, NULL4, [h.blickX, h.blickY, h.lid, 1]);
      teil(f.teile[1], f.stoffe[0], false, [122, 522, -58, h.armL], NULL4, NULL4);
      // Die Hand gehört an die rechte Schulter: 0 hängt sie, 1 ist sie oben wie im Bild
      const a = h.armR; teil(f.teile[2], f.stoffe[1], true, [52, 204, -34, -2.24 * (1 - a) + h.wink], [792 - 52 - 64 * a, 648 - 204 - 108 * a, 0, Math.PI * (1 - a)], NULL4);
    },
  };
}
