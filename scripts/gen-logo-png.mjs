#!/usr/bin/env node
/**
 * Erzeugt die Logo-PNGs aus den SVGs von gen-logo.mjs (zuerst laufen
 * lassen): PWA-Icon 512, OG-/Social-Bild 1200x630 und die Master fuer
 * die nativen Icons (native/brand/), die native/scripts/
 * gen-native-assets.py weiterverarbeitet.
 *
 * Aufruf: node scripts/gen-logo-png.mjs   (braucht sharp aus next)
 */
import { readFileSync, mkdirSync } from "fs";
import { dirname, join } from "path";
import { fileURLToPath } from "url";
import { createRequire } from "module";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(join(root, "package.json"));
const sharp = require("sharp");

const CREAM = { r: 0xf7, g: 0xf3, b: 0xee, alpha: 1 }; // #f7f3ee warmer Grund
const markSvg = readFileSync(join(root, "public/brand/logo-mark.svg"));
const fullSvg = readFileSync(join(root, "public/brand/logo-full.svg"));

async function main() {
  // PWA-/Apple-Icon 512 (deckend, weiss — wie icon-any.svg)
  await sharp(readFileSync(join(root, "public/icons/icon-any.svg")))
    .resize(512, 512)
    .png()
    .toFile(join(root, "public/icons/icon-512.png"));
  console.log("geschrieben: public/icons/icon-512.png");

  // OG-/Social-Bild 1200x630: Gesamtlogo auf Creme
  const logo = await sharp(fullSvg).resize(760).png().toBuffer();
  const meta = await sharp(logo).metadata();
  await sharp({
    create: { width: 1200, height: 630, channels: 4, background: CREAM },
  })
    .composite([
      { input: logo, left: Math.round((1200 - meta.width) / 2), top: Math.round((630 - meta.height) / 2) },
    ])
    .png()
    .toFile(join(root, "public/og-image.png"));
  console.log("geschrieben: public/og-image.png");

  // Native Master: Zeichen transparent (fuer Foreground/Splash-Komposition)
  mkdirSync(join(root, "native/brand"), { recursive: true });
  await sharp(markSvg)
    .resize(1024, 663)
    .png()
    .toFile(join(root, "native/brand/logo-mark-1024.png"));
  console.log("geschrieben: native/brand/logo-mark-1024.png");

  // App-Icon-Master 1024: Zeichen auf Creme, deckend (iOS-Vollformat)
  const iconMark = await sharp(markSvg).resize(820).png().toBuffer();
  const im = await sharp(iconMark).metadata();
  await sharp({
    create: { width: 1024, height: 1024, channels: 4, background: CREAM },
  })
    .composite([
      { input: iconMark, left: Math.round((1024 - im.width) / 2), top: Math.round((1024 - im.height) / 2) },
    ])
    .png()
    .toFile(join(root, "native/brand/app-icon-1024.png"));
  console.log("geschrieben: native/brand/app-icon-1024.png");
  console.log("Fertig.");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
