"use client";

import { useEffect, useRef } from "react";

/** Bild der Wand: scripts/neu/wand.html, 6 x 4 Felder, kachelt nahtlos. */
const WAND = "/media/neu/wand.webp";
/** Die Zeichenfläche ist größer als die Kugel, damit Verformung und Schein Platz haben. */
const RAND = 1.3;

const VERT = `#version 300 es
in vec2 a; out vec2 v; void main(){ v = a; gl_Position = vec4(a, 0., 1.); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 v; out vec4 o;
uniform sampler2D wand; uniform float t, px; uniform vec2 zeiger, ort;

float form(float w){
  return 1. + .02*sin(2.*w + 3.4 + t*.45) + .019*sin(3.*w + 1.2 - t*.6) + .005*sin(5.*w + t*.8) + .02*dot(zeiger, vec2(cos(w), sin(w)));
}
/* Farben des Regenbogens, über die Proben zusammen weiß */
vec3 band(float x){ return clamp(vec3(1.5 - abs(4.*x - 1.) , 1.5 - abs(4.*x - 2.), 1.5 - abs(4.*x - 3.)), 0., 1.); }

void main(){
  vec2 p = v * ${RAND.toFixed(2)};
  float r = length(p), f = form(atan(p.y, p.x)), d = r / f;
  float weich = px * 1.5;
  float drin = 1. - smoothstep(1. - weich, 1. + weich, d);
  vec3 c = vec3(0.);
  if (drin > 0.) {
    float e = min(d, 1.);
    float bieg = smoothstep(.45, 1.05, e);
    float beugung = bieg * bieg * bieg;
    vec2 q = vec2(p.x, -p.y);
    vec3 summe = vec3(0.), gewicht = vec3(0.);
    const int N = 20;
    vec2 gx = dFdx(q) * GROESSE, gy = dFdy(q) * GROESSE;
    float gr = 1. + 3.*beugung;
    float korn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    for (int i = 0; i < N; i++) {
      float x = (float(i) + korn) / float(N);
      float k = 1. + beugung * mix(.34, .52, x) + .05*bieg; /* nach außen immer weiter, nie zurück: sonst falten sich die Bilder */
      vec2 uv = ort + q * k * GROESSE;
      vec3 g = band(x);
      summe += textureGrad(wand, uv, gx*gr, gy*gr).rgb * g; gewicht += g;
    }
    c = summe / gewicht;
    /* Glas: violetter Schleier zum Rand, dünne helle Kante, oben links und unten rechts stärker */
    float w = atan(p.y, p.x);
    float kante = pow(e, 26.), saum = pow(e, 7.);
    vec3 schiller = .5 + .5*cos(vec3(0., 1.9, 3.9) + w*2. + e*9. + t*.25);
    vec3 lila = mix(vec3(.45, .32, .95), schiller, .35);
    c = mix(c, c*.78 + lila*.42, saum*.85);
    c += mix(vec3(.72, .66, 1.), schiller, .3) * kante * (.42 + .3*sin(w*2. - .6));
  }
  float schein = exp(-max(d - 1., 0.)*26.) * .13 * (1. - drin);
  vec3 licht = vec3(.55, .45, 1.) * schein;
  o = vec4(c*drin + licht, clamp(drin + schein, 0., 1.));
}`;

export default function Glaskugel({ className = "" }: { className?: string }) {
  const huelle = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = flaeche.current, box = huelle.current;
    const gl = cv?.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    if (!cv || !box || !gl) return; // ohne WebGL bleibt das ruhende Bild stehen

    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    const teil = (art: number, text: string) => {
      const sh = gl.createShader(art)!;
      gl.shaderSource(sh, text);
      gl.compileShader(sh);
      return sh;
    };
    // Ein Feld der Wand (1/6 x 1/4) ist 160 px breit, die Kugel hat 190 px Halbmesser.
    const pr = gl.createProgram()!;
    gl.attachShader(pr, teil(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, teil(gl.FRAGMENT_SHADER, FRAG.replaceAll("GROESSE", "vec2(.19792, .29688)")));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(pr, "a");
    gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    const u = (n: string) => gl.getUniformLocation(pr, n);
    const uT = u("t"), uPx = u("px"), uZ = u("zeiger"), uO = u("ort");

    let bereit = false, sichtbar = true, bild = 0, zeit = 0, vorher = 0;
    const ziel = [0, 0], z = [0, 0];

    const malen = () => {
      if (!bereit) return;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform1f(uT, zeit);
      gl.uniform1f(uPx, (2 * RAND) / Math.max(cv.width, 1));
      gl.uniform2f(uZ, z[0], z[1]);
      // Start: das Feld mit dem Laptop steht in der Mitte, dann zieht die Wand langsam weiter.
      gl.uniform2f(uO, 0.25 + zeit * 0.0085 + z[0] * 0.012, 0.375 + zeit * 0.0055 - z[1] * 0.018);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    const lauf = (jetzt: number) => {
      zeit += Math.min((jetzt - vorher) / 1000, 0.05);
      vorher = jetzt;
      z[0] += (ziel[0] - z[0]) * 0.05;
      z[1] += (ziel[1] - z[1]) * 0.05;
      malen();
      bild = requestAnimationFrame(lauf);
    };
    const schalten = () => {
      cancelAnimationFrame(bild);
      if (!bereit) return;
      if (ruhig.matches || !sichtbar || document.hidden) return malen();
      vorher = performance.now();
      bild = requestAnimationFrame(lauf);
    };

    const tex = gl.createTexture();
    const img = new Image();
    img.onload = () => {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      bereit = true;
      box.dataset.da = "1";
      schalten();
    };
    img.src = WAND;

    const groesse = new ResizeObserver(() => {
      const n = Math.round(cv.clientWidth * Math.min(window.devicePixelRatio || 1, 2));
      if (n && cv.width !== n) { cv.width = n; cv.height = n; malen(); }
    });
    groesse.observe(cv);
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; schalten(); });
    blick.observe(cv);
    const zeigen = (e: PointerEvent) => {
      const r = cv.getBoundingClientRect();
      const x = (e.clientX - r.left - r.width / 2) / window.innerWidth, y = (r.top + r.height / 2 - e.clientY) / window.innerHeight;
      ziel[0] = Math.max(-1, Math.min(1, x * 2));
      ziel[1] = Math.max(-1, Math.min(1, y * 2));
    };
    const verloren = (e: Event) => { e.preventDefault(); bereit = false; cancelAnimationFrame(bild); delete box.dataset.da; };
    window.addEventListener("pointermove", zeigen, { passive: true });
    document.addEventListener("visibilitychange", schalten);
    ruhig.addEventListener("change", schalten);
    cv.addEventListener("webglcontextlost", verloren);
    return () => {
      bereit = false;
      img.onload = null;
      cancelAnimationFrame(bild);
      groesse.disconnect();
      blick.disconnect();
      window.removeEventListener("pointermove", zeigen);
      document.removeEventListener("visibilitychange", schalten);
      ruhig.removeEventListener("change", schalten);
      cv.removeEventListener("webglcontextlost", verloren);
      gl.deleteTexture(tex);
      gl.deleteProgram(pr);
    };
  }, []);

  return (
    <div ref={huelle} className={className} aria-hidden>
      <canvas ref={flaeche} />
    </div>
  );
}
