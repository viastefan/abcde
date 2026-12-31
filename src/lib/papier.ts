/**
 * Farbige Papierbahnen für den Gutschein auf /reinigung (Stefan, 31.12.2026: „Gutschein geiler darstellen, farbig, editorial Hintergrund, geil neu animiert").
 * Übereinandergelegte Bahnen von Kobalt über Violett und Magenta bis Koralle, Rosé und Sand, jede mit eigener Kante und eigenem Schatten, die langsam übereinander weiterziehen. Dieselbe Welt wie die gemalten Falten (public/media/gemalt/falte-*.webp), aber live und gestochen scharf.
 * Beim Aufdecken schießt einmal eine Welle Farbe hindurch (`schub`), unter Finger und Maus wölbt sich das Papier (`druck`). Bahnen, die unter weißer Schrift liegen (`schrift`), bleiben als Ganzes dunkel genug zum Lesen: Kobalt, Blau, Violett, Magenta; erst dahinter leuchten Koralle, Rosé und Sand.
 */
const VERT = `#version 300 es
void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(p*2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; out vec4 f;
uniform vec2 g; uniform float z, fluss, farbe, dpr; uniform vec3 druck; uniform vec4 schrift; uniform float frei;
float h(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i = floor(p), u = fract(p); u = u*u*(3. - 2.*u); return mix(mix(h(i), h(i + vec2(1., 0.)), u.x), mix(h(i + vec2(0., 1.)), h(i + vec2(1., 1.)), u.x), u.y); }
vec3 ton(float u){ // Kobalt, Blau, Violett, Magenta (bis hier trägt es weiße Schrift), Himbeer, Koralle, Rosé, Sand
  const vec3 c[8] = vec3[8](vec3(.050,.150,.690), vec3(.070,.340,.965), vec3(.380,.230,.945), vec3(.760,.180,.640), vec3(.955,.330,.420), vec3(1.,.560,.450), vec3(1.,.765,.770), vec3(1.,.880,.730));
  u = clamp(u, 0., 1.)*7.; int i = int(min(u, 6.)); return mix(c[i], c[i + 1], u - float(i));
}
const float DICHT = 7.4;
float lauf(float s){ return s*DICHT + .52*sin(s*8.3 + 1.1) + .24*sin(s*17. + .4); }
// Farbe einer Bahn: vom Ort ihrer Mitte, dazu ein kleiner eigener Versatz, damit sich Nachbarn klar absetzen
float ecke, ende; // wie weit die Schrift und wie weit die freie Fläche reicht, auf derselben Achse wie s
vec3 bahn(float nr, float s, float r){
  float m = s - (r - .5)/DICHT, e = h(vec2(nr, 3.7)), u = (m < ecke ? .50*m/ecke : .50 + .5*(m - ecke)/max(ende - ecke, .12)) + .13*(e - .5) + farbe;
  float unter = 1. - smoothstep(.0, .06, m - .5/DICHT - ecke); vec3 c = ton(u); if (e > .84) c = mix(vec3(.66,.83,1.), vec3(.055,.41,.955), unter); // ab und zu eine Bahn Himmel dazwischen
  // Liegt die Bahn unter der Schrift, ist ihre Helligkeit gedeckelt; zu Helles sinkt in ein sattes Violett, nie in Grau
  vec3 lin = pow(c, vec3(2.2)), tief = mix(vec3(.010, .03, .42), vec3(.30, .01, .22), smoothstep(.2, .6, u)), lw = vec3(.2126, .7152, .0722); float hell = dot(lin, lw), dt = dot(tief, lw);
  return pow(mix(tief, lin, clamp((mix(1., .185, unter) - dt)/max(hell - dt, .001), 0., 1.)), vec3(1./2.2));
}
vec2 biegen(vec2 p){ return p + .11*vec2(sin(p.y*3.1 + z*.42) + .45*sin(p.y*6.3 - z*.3 + 1.), sin(p.x*2.4 - z*.36)); }
void main(){
  vec2 px = vec2(gl_FragCoord.x, g.y - gl_FragCoord.y), uv = px/g; float kurz = min(g.x, g.y); vec2 p = (px - vec2(0., g.y))/kurz; // Ursprung unten links
  vec2 q = biegen(p);
  vec2 o = p - (druck.xy - vec2(0., g.y))/kurz; float fern = exp(-dot(o, o)*13.); q += o*fern*druck.z*.9;
  float weit = dot(vec2(g.x, -g.y)/kurz, normalize(vec2(.86, -.52))), s = dot(q, normalize(vec2(.86, -.52)))/weit; s += .02*(n(q*3. + z*.08) - .5);
  ecke = dot(biegen((schrift.zy*g - vec2(0., g.y))/kurz), normalize(vec2(.86, -.52)))/weit; ende = dot(biegen((vec2(frei, .04)*g - vec2(0., g.y))/kurz), normalize(vec2(.86, -.52)))/weit;
  float v = lauf(s) - fluss, nr = floor(v), r = v - nr, steil = max(length(vec2(dFdx(v), dFdy(v))), 1e-5), da = r/steil/dpr, ab = (1. - r)/steil/dpr; // Abstand zu den Kanten in CSS-Pixeln
  if (steil > .6) { da = 9.; ab = 9.; }
  vec3 c = bahn(nr, s, r), vor = bahn(nr - 1., s, 1.);
  c *= mix(.94, 1.07, r);                                   // jede Bahn wölbt sich zum Licht
  c *= 1. - .40*exp(-da/9.) - .20*exp(-da/30.);              // Schatten der Bahn darüber
  c += (.16 + .10*fern*druck.z)*exp(-ab/1.6);                // Licht auf der eigenen Kante
  c = mix(vor*1.07 + .12, c, clamp(da*dpr, 0., 1.));
  // feine Fasern entlang der Bahn und Korn wie auf Pappe
  float quer = dot(q, vec2(.52, .86)); c *= 1. + .05*(n(vec2(v*26., quer*5.)) - .5) + .035*(n(vec2(v*70., quer*14.)) - .5); c += (h(floor(px*1.)+.5) - .5)*.035;
  f = vec4(clamp(c, 0., 1.), 1.);
}`;

export class Papier {
  private u: Record<string, WebGLUniformLocation | null> = {}; private p: WebGLProgram;
  private constructor(readonly gl: WebGL2RenderingContext) {
    const p = (this.p = gl.createProgram()!); for (const [k, q] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, q); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "Papier");
    gl.useProgram(p); for (const k of ["g", "z", "fluss", "farbe", "dpr", "druck", "schrift", "frei"]) this.u[k] = gl.getUniformLocation(p, k);
  }
  /** `null`: kein WebGL, dann bleibt der Verlauf aus dem CSS stehen. Das Bild bleibt erhalten, weil die beschlagene Scheibe es als Vorlage abmalt. */
  static auf(c: HTMLCanvasElement) { try { const gl = c.getContext("webgl2", { alpha: false, antialias: false, preserveDrawingBuffer: true, powerPreference: "low-power" }); return gl ? new Papier(gl) : null; } catch { return null; } }
  /** druck: Ort in CSS-Pixeln und Kraft, schrift: links, oben, rechts, unten in Teilen der Fläche; frei: wie weit nach rechts die Farbe offen liegt. */
  malen(zeit: number, fluss: number, farbe: number, dpr: number, druck: [number, number, number], schrift: [number, number, number, number], frei = 1) {
    const { gl, u } = this, w = gl.drawingBufferWidth, h = gl.drawingBufferHeight; gl.viewport(0, 0, w, h);
    gl.uniform2f(u.g, w, h); gl.uniform1f(u.z, zeit); gl.uniform1f(u.fluss, fluss); gl.uniform1f(u.farbe, farbe); gl.uniform1f(u.dpr, dpr); gl.uniform3f(u.druck, druck[0] * dpr, druck[1] * dpr, druck[2]); gl.uniform4f(u.schrift, ...schrift); gl.uniform1f(u.frei, frei); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  weg() { this.gl.deleteProgram(this.p); this.gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
