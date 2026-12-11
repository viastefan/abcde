#!/usr/bin/env node
/**
 * Erzeugt die statischen Logo-SVGs aus der kanonischen Quelle
 * src/lib/logomark.ts (S-Band-Zeichen + Schriftzug, Entscheidung
 * 11. Dez. 2026). Die Pfaddaten werden per Regex aus der TS-Datei
 * gelesen — EIN Datenstand fuer App, Web und Social.
 *
 * Aufruf: node scripts/gen-logo.mjs
 * Schreibt: public/brand/logo-mark.svg, public/brand/logo-mark-light.svg,
 *           public/brand/logo-mark-subtle.svg,
 *           public/brand/logo-mark-subtle-light.svg,
 *           public/brand/logo-full.svg, public/brand/logo-full-light.svg,
 *           public/favicon.svg, public/icons/icon-any.svg,
 *           public/icons/icon-maskable.svg
 * PNGs (icon-512, OG-Bild, native Master) erzeugt gen-logo-png.mjs.
 */
import { readFileSync, writeFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ts = readFileSync(join(root, "src/lib/logomark.ts"), "utf8");

function grab(name) {
  const m = ts.match(new RegExp(`${name} = "([^"]+)"`));
  if (!m) throw new Error(`Konstante ${name} nicht in logomark.ts gefunden`);
  return m[1];
}

const MARK_D = grab("LOGO_MARK_D");
const MARK_VB = grab("LOGO_MARK_VIEWBOX");
const WORD_D = grab("LOGO_WORDMARK_D");
const WORD_VB = grab("LOGO_WORDMARK_VIEWBOX");

const INK = "#171410"; // Fast-Schwarz (Marken-Tinte, warm)
const PAPER = "#ffffff";
const LIGHT = "#ffffff";
const SUBTLE = "#8a8781"; // dezente Toenung auf hellem Grund (LOGO_TONES)
const SUBTLE_LIGHT = "#98938e"; // dezente Toenung auf dunklem Grund

/** Seitenverhaeltnisse aus den viewBoxen */
const [, , mw, mh] = MARK_VB.split(" ").map(Number);
const [, , ww, wh] = WORD_VB.split(" ").map(Number);

/** Zeichen allein, transparenter Grund. */
const markSvg = (fill) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${MARK_VB}">\n  <path d="${MARK_D}" fill="${fill}" fill-rule="evenodd"/>\n</svg>\n`;

/**
 * Gesamtlogo wie in der Vorlage: Zeichen mittig ueber dem Schriftzug.
 * Masse aus dem Original uebernommen (Zeichen ≈ 55 % der Schriftzug-
 * Breite, Abstand ≈ 6,5 % der Breite).
 */
function fullSvg(fill) {
  const W = ww;
  const markW = W * 0.551;
  const markH = (markW * mh) / mw;
  const gap = W * 0.065;
  const H = markH + gap + wh;
  const markX = (W - markW) / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W.toFixed(1)} ${H.toFixed(1)}">
  <g transform="translate(${markX.toFixed(1)} 0) scale(${(markW / mw).toFixed(4)})"><path d="${MARK_D}" fill="${fill}" fill-rule="evenodd"/></g>
  <g transform="translate(0 ${(markH + gap).toFixed(1)})"><path d="${WORD_D}" fill="${fill}" fill-rule="evenodd"/></g>
</svg>\n`;
}

/** App-Icon-SVG: Zeichen auf Grund, Fuellgrad = Anteil der Breite. */
function iconSvg(bg, fillRatio, rounded) {
  const S = 512;
  const w = S * fillRatio;
  const h = (w * mh) / mw;
  const x = (S - w) / 2;
  const y = (S - h) / 2;
  const rx = rounded ? ` rx="112"` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512"${rx} fill="${bg}"/>
  <g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${(w / mw).toFixed(4)})"><path d="${MARK_D}" fill="${INK}" fill-rule="evenodd"/></g>
</svg>\n`;
}

function write(rel, content) {
  const p = join(root, rel);
  mkdirSync(dirname(p), { recursive: true });
  writeFileSync(p, content);
  console.log("geschrieben:", rel);
}

write("public/brand/logo-mark.svg", markSvg(INK));
write("public/brand/logo-mark-subtle.svg", markSvg(SUBTLE));
write("public/brand/logo-mark-subtle-light.svg", markSvg(SUBTLE_LIGHT));
write("public/brand/logo-mark-light.svg", markSvg(LIGHT));
write("public/brand/logo-full.svg", fullSvg(INK));
write("public/brand/logo-full-light.svg", fullSvg(LIGHT));
write("public/favicon.svg", iconSvg(PAPER, 0.78, true));
write("public/icons/icon-any.svg", iconSvg(PAPER, 0.8, false));
write("public/icons/icon-maskable.svg", iconSvg(PAPER, 0.62, false));
console.log("Fertig.");
