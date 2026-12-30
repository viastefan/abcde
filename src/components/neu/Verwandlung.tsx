"use client";

import { useEffect, useRef, type ReactNode } from "react";
import s from "./neu.module.css";

/**
 * Glaskugel, aus der beim Scrollen das App-Fenster wird (Stefan, 30.12.2026).
 * Die Kugel steht zuerst im Kopf ([data-kugel] gibt Ort und Größe vor). Beim Scrollen fällt sie nach unten, zieht sich auf
 * die Fläche von [data-ziel] (Rechner: App-Fenster, Handy: iPhone), innen wächst die App aus der Mitte heraus.
 * Am Ende übernimmt das echte Element an genau derselben Stelle. Der helle Grund steigt dabei von unten hoch.
 */
const WAND = "/media/neu/wand.webp"; // scripts/neu/wand.html, 8 x 5 Felder à 160 px, kachelt nahtlos
const FENSTER = "/media/neu/fenster.webp"; // Bild des fertigen Fensters: scripts/neu/fenster.cjs
const HANDY = "/media/handy/heute.webp?v=11";
const FILM = "/media/buehne/";

const VERT = `#version 300 es
in vec2 a; void main(){ gl_Position = vec4(a, 0., 1.); }`;

/* Alles in CSS-Pixeln ab der Mitte der Form, y nach unten. */
const FRAG = `#version 300 es
precision highp float;
out vec4 o;
uniform sampler2D wand, app;
uniform vec2 res, mitte, halb, appHalb, ort, zeiger;
uniform float dpr, t, radius, ecke, glas, zoom, appDa;

float kasten(vec2 p, vec2 h, float c){ vec2 q = abs(p) - h + c; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - c; }
vec3 band(float x){ return clamp(vec3(1.5 - abs(4.*x - 1.), 1.5 - abs(4.*x - 2.), 1.5 - abs(4.*x - 3.)), 0., 1.); }

vec3 innen(vec2 x, float unscharf){
  vec2 f = 1. / (vec2(1280., 800.) * zoom * radius / 190.);
  float g = unscharf / dpr;
  vec3 c = textureGrad(wand, ort + x*f, vec2(g, 0.)*f, vec2(0., g)*f).rgb;
  if (appDa > 0.) {
    float k = kasten(x, appHalb, appHalb.x * (appHalb.y > appHalb.x ? .26 : .025));
    vec2 h = .5 / appHalb;
    vec3 b = textureGrad(app, clamp(.5 + x*h, .001, .999), vec2(g, 0.)*h, vec2(0., g)*h).rgb;
    c = mix(c * (1. - .5*appDa*exp(-max(k, 0.)/24.)), b, appDa * (1. - smoothstep(-.7, .7, k)));
  }
  return c;
}

void main(){
  vec2 p = vec2(gl_FragCoord.x, res.y*dpr - gl_FragCoord.y)/dpr - mitte;
  float w = atan(-p.y, p.x);
  float beule = .02*sin(2.*w + 3.4 + t*.45) + .019*sin(3.*w + 1.2 - t*.6) + .005*sin(5.*w + t*.8) + .02*dot(zeiger, vec2(cos(w), sin(w)));
  float sd = kasten(p, halb, ecke) - beule*radius*glas;
  float drin = 1. - smoothstep(-.75, .75, sd*dpr);
  float schein = exp(-max(sd, 0.)/radius*26.) * .13 * (1. - drin) * glas;
  vec3 c = vec3(0.);
  if (drin > 0.) {
    float e = clamp(1. + sd/radius, 0., 1.);
    float bieg = smoothstep(.45, 1.05, e), beugung = bieg*bieg*bieg*glas;
    if (beugung < .002) c = innen(p, 1.);
    else {
      vec3 summe = vec3(0.), gewicht = vec3(0.);
      float korn = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
      const int N = 18;
      for (int i = 0; i < N; i++) {
        float x = (float(i) + korn)/float(N);
        vec3 g = band(x);
        summe += innen(p*(1. + beugung*mix(.34, .52, x) + .05*bieg*glas), 1. + 3.*beugung) * g;
        gewicht += g;
      }
      c = summe/gewicht;
    }
    vec3 schiller = .5 + .5*cos(vec3(0., 1.9, 3.9) + w*2. + e*9. + t*.25);
    c = mix(c, c*.78 + mix(vec3(.45, .32, .95), schiller, .35)*.42, pow(e, 7.)*.85*glas);
    c += mix(vec3(.72, .66, 1.), schiller, .3) * pow(e, 26.) * (.42 + .3*sin(w*2. - .6)) * glas;
  }
  o = vec4(c*drin + vec3(.55, .45, 1.)*schein, clamp(drin + schein, 0., 1.));
}`;

const UNI = ["wand", "app", "res", "mitte", "halb", "appHalb", "ort", "zeiger", "dpr", "t", "radius", "ecke", "glas", "zoom", "appDa"] as const;
const klemm = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, x: number) => a + (b - a) * x;
/** Weicher Verlauf von a nach b. */
const weich = (a: number, b: number, x: number) => { const y = klemm((x - a) / (b - a)); return y * y * y * (y * (y * 6 - 15) + 10); };

function laden(src: string) {
  return new Promise<HTMLImageElement>((ja, nein) => { const i = new Image(); i.onload = () => ja(i); i.onerror = nein; i.src = src; });
}

export default function Verwandlung({ children, titel, aria }: { children: ReactNode; titel: string; aria: string }) {
  const weg = useRef<HTMLDivElement>(null);
  const buehne = useRef<HTMLDivElement>(null);
  const flaeche = useRef<HTMLCanvasElement>(null);
  const grund = useRef<HTMLDivElement>(null);
  const film = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const W = weg.current!, B = buehne.current!, cv = flaeche.current!, G = grund.current!, V = film.current!;
    const ruhig = window.matchMedia("(prefers-reduced-motion: reduce)");
    const schmal = window.matchMedia("(max-width: 820px)");
    const gl = cv.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false });
    let aus = false, bereit = false, sichtbar = true, bild = 0, vorher = 0, zeit = 0, fort = -1, fertig = false;
    let pr: WebGLProgram | null = null;
    const u = {} as Record<(typeof UNI)[number], WebGLUniformLocation | null>;
    const ziel = [0, 0], z = [0, 0];
    const m = { b: 0, h: 0, dpr: 1, kx: 0, ky: 0, r: 190, fx: 0, fy: 0, fw: 1, fh: 1, ecke: 14 };

    /** Orte einmal messen, nicht bei jedem Bild. */
    const messen = () => {
      m.b = B.clientWidth; m.h = B.clientHeight;
      const w0 = W.getBoundingClientRect(), b0 = B.getBoundingClientRect();
      const k = W.querySelector("[data-kugel]")!.getBoundingClientRect();
      m.r = k.width / 2; m.kx = k.left - w0.left + m.r; m.ky = k.top - w0.top + m.r;
      const f = [...B.querySelectorAll<HTMLElement>("[data-ziel]")].find((x) => x.offsetWidth)!;
      const r = f.getBoundingClientRect();
      m.fw = r.width; m.fh = r.height; m.fx = r.left - b0.left + r.width / 2; m.fy = r.top - b0.top + r.height / 2;
      m.ecke = parseFloat(getComputedStyle(f).borderTopLeftRadius) || 14;
      // Höchstens rund 4 Mio. Bildpunkte, damit es auf großen Schirmen flüssig bleibt.
      m.dpr = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(4e6 / (m.b * m.h)));
      const cw = Math.round(m.b * m.dpr), ch = Math.round(m.h * m.dpr);
      if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    };
    const stand = () => {
      const strecke = W.offsetHeight - B.offsetHeight;
      const p = strecke > 0 ? klemm(-W.getBoundingClientRect().top / strecke) : 0;
      return ruhig.matches ? (p < 0.4 ? 0 : 1) : p;
    };

    const zeichnen = (v: number) => {
      const steigt = weich(0.16, 0.74, v);
      G.style.transform = `translate3d(0,${(1 - steigt) * 100}%,0)`;
      G.style.borderRadius = `50% 50% 0 0 / ${(1 - steigt) * 34}vh ${(1 - steigt) * 34}vh 0 0`;
      const da = v > (bereit ? 0.865 : 0.6);
      if (da !== fertig) {
        fertig = da;
        B.toggleAttribute("data-fertig", da);
        if (da && !schmal.matches && !ruhig.matches) { V.currentTime = 0; V.play().catch(() => {}); } else V.pause();
      }
      if (!gl || !bereit) return;
      const auf = weich(0.1, 0.86, v), glas = 1 - weich(0.42, 0.86, v);
      const schwung = Math.sin(Math.PI * auf); // unterwegs: länger und tiefer wie ein Tropfen
      const hw = mix(m.r, m.fw / 2, auf) * (1 - 0.1 * schwung), hh = mix(m.r, m.fh / 2, auf) * (1 + 0.1 * schwung);
      const x = mix(m.kx, m.fx, weich(0, 0.6, v)), y = mix(m.ky, m.fy, weich(0, 0.7, v)) + m.h * 0.05 * schwung;
      const gross = mix(0.02, 1, weich(0.02, 0.8, v)) // wächst aus der Mitte;
      const rand = m.r * 0.32 * glas + 2;
      gl.viewport(0, 0, cv.width, cv.height);
      gl.disable(gl.SCISSOR_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.enable(gl.SCISSOR_TEST); // nur dort rechnen, wo die Form steht
      gl.scissor(Math.floor((x - hw - rand) * m.dpr), Math.floor((m.h - y - hh - rand) * m.dpr), Math.ceil((hw + rand) * 2 * m.dpr), Math.ceil((hh + rand) * 2 * m.dpr));
      gl.uniform2f(u.res, m.b, cv.height / m.dpr);
      gl.uniform1f(u.dpr, m.dpr);
      gl.uniform1f(u.t, zeit);
      gl.uniform2f(u.mitte, x, y);
      gl.uniform2f(u.halb, hw, hh);
      gl.uniform1f(u.radius, m.r);
      gl.uniform1f(u.ecke, mix(Math.min(hw, hh), m.ecke, weich(0.2, 0.86, v)));
      gl.uniform1f(u.glas, glas);
      gl.uniform1f(u.zoom, mix(1, 2.2, auf));
      gl.uniform1f(u.appDa, klemm((v - 0.05) / 0.03));
      gl.uniform2f(u.appHalb, (m.fw / 2) * gross, (m.fh / 2) * gross);
      gl.uniform2f(u.zeiger, z[0], z[1]);
      // Start: das Feld mit dem Laptop steht in der Mitte, dann zieht die Wand langsam weiter.
      gl.uniform2f(u.ort, 0.1875 + zeit * 0.0095 + z[0] * 0.01, 0.3 + zeit * 0.0065 - z[1] * 0.015);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const lauf = (jetzt: number) => {
      const dt = Math.min((jetzt - vorher) / 1000, 0.05);
      vorher = jetzt; zeit += dt;
      const f = 1 - Math.exp(-dt * 11), p = stand();
      fort = Math.abs(p - fort) < 0.0004 ? p : fort + (p - fort) * f;
      z[0] += (ziel[0] - z[0]) * f * 0.35; z[1] += (ziel[1] - z[1]) * f * 0.35;
      // Fenster steht und niemand scrollt: nichts mehr rechnen.
      if (!(fertig && fort > 0.9 && p > 0.9)) zeichnen(fort);
      bild = requestAnimationFrame(lauf);
    };
    const schalten = () => {
      cancelAnimationFrame(bild);
      if (aus) return;
      if (fort < 0) fort = stand();
      if (ruhig.matches) { fort = stand(); return zeichnen(fort); }
      if (!sichtbar || document.hidden) { V.pause(); return; }
      if (fertig && !schmal.matches) V.play().catch(() => {});
      vorher = performance.now();
      bild = requestAnimationFrame(lauf);
    };
    const neu = () => { messen(); zeichnen(Math.max(fort, 0)); };

    const textur = (platz: number, img: HTMLImageElement, kacheln: boolean) => {
      if (!gl) return;
      gl.activeTexture(gl.TEXTURE0 + platz);
      gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const wrap = kacheln ? gl.REPEAT : gl.CLAMP_TO_EDGE;
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    };
    const einrichten = async () => {
      if (!gl) return; // ohne WebGL bleibt das ruhende Bild der Kugel, das Fenster blendet ein
      const teil = (art: number, text: string) => { const sh = gl.createShader(art)!; gl.shaderSource(sh, text); gl.compileShader(sh); return sh; };
      pr = gl.createProgram()!;
      gl.attachShader(pr, teil(gl.VERTEX_SHADER, VERT));
      gl.attachShader(pr, teil(gl.FRAGMENT_SHADER, FRAG));
      gl.linkProgram(pr);
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return; }
      const [wand, app] = await Promise.all([laden(WAND), laden(schmal.matches ? HANDY : FENSTER)]);
      if (aus) return;
      gl.useProgram(pr);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      const a = gl.getAttribLocation(pr, "a");
      gl.enableVertexAttribArray(a);
      gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const n of UNI) u[n] = gl.getUniformLocation(pr, n);
      textur(0, wand, true); textur(1, app, false);
      gl.uniform1i(u.wand, 0); gl.uniform1i(u.app, 1);
      bereit = true;
      W.dataset.da = "1";
      neu();
    };

    messen();
    schalten();
    einrichten().catch(() => {});

    const groesse = new ResizeObserver(neu);
    groesse.observe(B); groesse.observe(W);
    const blick = new IntersectionObserver(([e]) => { sichtbar = e.isIntersecting; schalten(); });
    blick.observe(W);
    const zeigen = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      ziel[0] = Math.max(-1, Math.min(1, (2 * (e.clientX - m.kx)) / window.innerWidth));
      ziel[1] = Math.max(-1, Math.min(1, (2 * (m.ky - e.clientY)) / window.innerHeight));
    };
    const rollen = () => { if (ruhig.matches) { fort = stand(); zeichnen(fort); } };
    const geraet = () => {
      messen();
      laden(schmal.matches ? HANDY : FENSTER).then((i) => { if (!aus && bereit) { textur(1, i, false); neu(); } }).catch(() => {});
    };
    const verloren = (e: Event) => { e.preventDefault(); bereit = false; delete W.dataset.da; };
    const zurueck = () => { einrichten().catch(() => {}); };
    window.addEventListener("pointermove", zeigen, { passive: true });
    window.addEventListener("scroll", rollen, { passive: true });
    document.addEventListener("visibilitychange", schalten);
    ruhig.addEventListener("change", schalten);
    schmal.addEventListener("change", geraet);
    cv.addEventListener("webglcontextlost", verloren);
    cv.addEventListener("webglcontextrestored", zurueck);
    return () => {
      aus = true; bereit = false;
      cancelAnimationFrame(bild);
      groesse.disconnect(); blick.disconnect();
      window.removeEventListener("pointermove", zeigen);
      window.removeEventListener("scroll", rollen);
      document.removeEventListener("visibilitychange", schalten);
      ruhig.removeEventListener("change", schalten);
      schmal.removeEventListener("change", geraet);
      cv.removeEventListener("webglcontextlost", verloren);
      cv.removeEventListener("webglcontextrestored", zurueck);
      if (gl && pr) gl.deleteProgram(pr);
    };
  }, []);

  return (
    <div ref={weg} className={s.weg}>
      <div ref={buehne} className={s.buehne}>
        <div ref={grund} className={s.grund} aria-hidden />
        <canvas ref={flaeche} className={s.flaeche} aria-hidden />
        <div className={s.fenster} data-ziel role="img" aria-label={aria}>
          <div className={s.leiste} aria-hidden>
            <span className={s.punkte}><i /><i /><i /></span>
            <span className={s.reiter}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/brand/stundello-s-stahl.png?v=8" alt="" />{titel}
            </span>
            <span className={s.plus}>+</span>
          </div>
          <video ref={film} muted playsInline loop preload="none" poster={`${FILM}schicht-poster.webp?v=11`} aria-hidden>
            <source src={`${FILM}schicht.mp4?v=11`} type="video/mp4" />
          </video>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className={s.handy} data-ziel src={HANDY} alt={aria} loading="lazy" />
      </div>
      {children}
    </div>
  );
}
