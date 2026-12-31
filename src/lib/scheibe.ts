/**
 * Beschlagene Scheibe für /reinigung (Wisch.tsx; Stefan, 31.12.2026: „hier einen QR-Code wischen, der −10 % gibt“ und „eindrucksvoller“).
 * Ein Bild liegt hinter dem Glas. Davor Beschlag aus weichem Dunst und kleinen Perlen; wo gewischt wurde, ist es klar, am Rand der Bahn steht Wasser und bricht das Licht, Tropfen laufen hinunter und ziehen ihre Spur.
 * Klar gewischt heißt durchsichtig: Dort sieht man die echte Seite dahinter, den lebendigen Gutschein, keine Kopie (Stefan, 31.12.2026: am Handy stand das Foto doppelt da). Das Bild hier dient nur noch dem Dunst und der Brechung in Tropfen und Rändern.
 * Die Maske (was schon klar ist) malt die Komponente auf eine kleine Leinwand, hier wird nur gezeichnet.
 */
export const TROPFEN = 20;
const VERT = `#version 300 es
out vec2 uv; void main(){ vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); uv = vec2(p.x, 1. - p.y); gl_Position = vec4(p*2. - 1., 0., 1.); }`;
const FRAG = `#version 300 es
precision highp float; in vec2 uv; out vec4 aus;
uniform sampler2D bild, maske; uniform vec2 res, ort; uniform float weg, stufe; uniform vec3 tropfen[${TROPFEN}];
float zufall(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x*p.y); }
vec3 dunst(vec2 u){ vec3 s = vec3(0.); for (int i = 0; i < 14; i++) { float a = float(i)*2.39996, r = sqrt((float(i) + .5)/14.)*.05; s += textureLod(bild, u + vec2(cos(a), sin(a)*res.x/res.y)*r, stufe).rgb; } return s/14.; }
vec4 perle(vec2 p, float z, float dicht){ vec2 c = floor(p/z), f = p/z - c - .5; if (zufall(c) > dicht) return vec4(0.); vec2 o = (vec2(zufall(c + 17.3), zufall(c + 5.1)) - .5)*.55; float r = .1 + .2*zufall(c + 9.7); vec2 d = (f - o)/r; float l = length(d); return vec4(d, 1. - smoothstep(.78, 1., l), l); }
// Wie klar ein Punkt ist: gewischt, oder die Welle am Ende ist schon darüber
float k(vec2 p){ float m = texture(maske, p/res).a; return weg <= 0. ? m : max(m, 1. - smoothstep(weg*1.2 - .16, weg*1.2, distance(p, ort)/length(res))); }
void main(){
  vec2 p = uv*res; float m = k(p), e = 2.2; vec2 g = vec2(k(p + vec2(e, 0.)) - k(p - vec2(e, 0.)), k(p + vec2(0., e)) - k(p - vec2(0., e)));
  float frei = smoothstep(.3, .74, m);
  // Beschlag: weicher Dunst, unten dichter, darin feine und einzelne größere Perlen, die das Bild gebrochen zeigen
  vec3 nebel = mix(dunst(uv), vec3(.905, .94, .975), .4 + .12*uv.y); nebel += (zufall(floor(p*1.7)) - .5)*.022;
  vec4 a = perle(p, 7., .62), b = perle(p + 31., 19., .34); vec4 q = b.z > 0. ? b : a; float stark = b.z > 0. ? 1. : .5;
  if (q.z > 0.) { vec3 darin = textureLod(bild, uv - q.xy*(b.z > 0. ? .035 : .018), 2.).rgb; float licht = smoothstep(.5, 0., distance(q.xy, vec2(-.32, -.38))); nebel = mix(nebel, darin*.92 + .1 + licht*.45 - .1*smoothstep(.55, 1., q.w)*max(0., q.y), q.z*.5*stark); }
  // Klar gewischt: am Rand der Bahn steht Wasser
  float rand = smoothstep(.02, .2, length(g)); vec2 n = length(g) > 1e-4 ? normalize(g) : vec2(0.);
  vec3 glas = textureLod(bild, uv + g*.05, 0.).rgb;
  float voll = 1. - frei*(1. - .85*rand); // wie dicht das Glas hier ist
  vec3 c = mix(nebel, glas, frei);
  c += rand*(pow(max(dot(n, vec2(.45, .89)), 0.), 2.)*.26 - max(dot(n, vec2(-.45, -.89)), 0.)*.12);
  // Tropfen
  for (int i = 0; i < ${TROPFEN}; i++) { vec3 w = tropfen[i]; if (w.z <= 0.) continue; vec2 d = (p - w.xy)/w.z; d.y *= d.y < 0. ? .74 : 1.02; float l = length(d); if (l > 1.) continue; float s = smoothstep(1., .86, l);
    vec3 darin = textureLod(bild, uv - d*l*vec2(.05, .05*res.x/res.y), 1.).rgb; float glanz = smoothstep(.34, .1, distance(d, vec2(-.34, -.4))), saum = smoothstep(.5, 1., l);
    c = mix(c, darin*(1.04 - .34*saum*max(0., -d.y + .25)) + glanz*.75 + saum*max(0., d.y)*.2, s); voll = max(voll, s); }
  voll = clamp(voll, 0., 1.); aus = vec4(clamp(c, 0., 1.)*voll, voll);
}`;

export class Scheibe {
  private p: WebGLProgram; private u: Record<string, WebGLUniformLocation | null> = {}; private bild: WebGLTexture; private maske: WebGLTexture; private stufe = 4;
  private constructor(readonly gl: WebGL2RenderingContext) {
    const p = (this.p = gl.createProgram()!); for (const [k, q] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) { const s = gl.createShader(k)!; gl.shaderSource(s, q); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || "Scheibe");
    gl.useProgram(p); for (const k of ["bild", "maske", "res", "ort", "weg", "stufe", "tropfen"]) this.u[k] = gl.getUniformLocation(p, k);
    const stoff = (n: number, mip: boolean) => { const t = gl.createTexture()!; gl.activeTexture(gl.TEXTURE0 + n); gl.bindTexture(gl.TEXTURE_2D, t); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); return t; };
    this.bild = stoff(0, true); this.maske = stoff(1, false); gl.uniform1i(this.u.bild, 0); gl.uniform1i(this.u.maske, 1);
  }
  static auf(c: HTMLCanvasElement) { try { const gl = c.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: "low-power" }); return gl ? new Scheibe(gl) : null; } catch { return null; } }
  dahinter(q: HTMLCanvasElement) { const { gl } = this; gl.activeTexture(gl.TEXTURE0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q); gl.generateMipmap(gl.TEXTURE_2D); this.stufe = Math.log2(q.width / 72); }
  wischen(q: HTMLCanvasElement) { const { gl } = this; gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, q); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); }
  malen(w: number, h: number, tropfen: Float32Array, weg: number, ort: [number, number]) { const { gl, u } = this; gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight); gl.uniform2f(u.res, w, h); gl.uniform2f(u.ort, ...ort); gl.uniform1f(u.weg, weg); gl.uniform1f(u.stufe, this.stufe); gl.uniform3fv(u.tropfen, tropfen); gl.drawArrays(gl.TRIANGLES, 0, 3); }
  weg() { const { gl } = this; gl.deleteTexture(this.bild); gl.deleteTexture(this.maske); gl.deleteProgram(this.p); gl.getExtension("WEBGL_lose_context")?.loseContext(); }
}
