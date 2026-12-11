#!/usr/bin/env node
/**
 * Erzeugt die PWA-/Apple-Icons (Logo-Entscheid 11.12.2026: nur die
 * Wortmarke — als Icon ein schlichtes „S" in Inter Tight, Weiß auf
 * dem Royal-Blau #2545D3; maskable mit Safe-Zone). Die PNGs liegen
 * bereits erzeugt in public/icons/ — dieses Skript hält das Design
 * als SVG-Quelle fest.
 *
 * Aufruf: node scripts/gen-pwa-icons.mjs   (braucht sharp aus next)
 */
import { readFileSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const sharp = require("sharp");

const CREAM = { r: 0xf7, g: 0xf3, b: 0xec, alpha: 1 }; // #F7F3EC (Grund der Icon-Basis)
const BLUE = { r: 0x25, g: 0x45, b: 0xd3, alpha: 1 }; // #2545D3 Primär (BRAND.accent)

const tinteSvg = readFileSync(join(root, "public/brand/logo-figur-tinte.svg"));
const weissSvg = readFileSync(join(root, "public/brand/logo-figur-weiss.svg"));

/** Quadrat in `bg`, Figur (SVG) zentriert auf `anteil` der Kantenlänge. */
async function icon({ svg, bg, size, anteil, out }) {
  const figurSize = Math.round(size * anteil);
  const figur = await sharp(svg, { density: 300 })
    .resize(figurSize, figurSize, { fit: "contain", background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  await sharp({ create: { width: size, height: size, channels: 4, background: bg } })
    .composite([{ input: figur, left: Math.round((size - figurSize) / 2), top: Math.round((size - figurSize) / 2) }])
    .png()
    .toFile(join(root, out));
  console.log("geschrieben:", out, `(${size}×${size}, Figur ${Math.round(anteil * 100)} %)`);
}

async function main() {
  // „any": Tinte auf Creme, Figur groß (die SVG trägt die Figur schon bei ~82 %).
  await icon({ svg: tinteSvg, bg: CREAM, size: 192, anteil: 0.94, out: "public/icons/icon-192.png" });
  await icon({ svg: tinteSvg, bg: CREAM, size: 512, anteil: 0.94, out: "public/icons/icon-512.png" });
  // Apple Touch Icon: deckend, ohne Transparenz (iOS rundet selbst).
  await icon({ svg: tinteSvg, bg: CREAM, size: 180, anteil: 0.94, out: "public/icons/apple-touch-icon.png" });
  // „maskable": Weiß auf Primär-Blau, Figur kleiner = Safe-Zone eingehalten.
  await icon({ svg: weissSvg, bg: BLUE, size: 512, anteil: 0.76, out: "public/icons/icon-maskable-512.png" });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
