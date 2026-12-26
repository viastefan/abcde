// Linien-Zeichen für Android: dieselbe sichtbare Größe wie auf dem iPhone (ios.mjs), 384 px.
// Aufruf: CHROME=<pfad> PW=<pfad zu playwright-core> node scripts/zeichen/android.mjs <zielordner>  (PNG, danach nach WebP wandeln)
import { mkdirSync } from "fs";
import { LINIE, ROLLEN, linie } from "./linie/linie.mjs";
const { chromium } = await import(process.env.PW || "playwright-core");
const ziel = process.argv[2];
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ viewport: { width: 400, height: 400 } });
for (const name of [...Object.keys(LINIE), ...Object.keys(ROLLEN)]) {
  await p.setContent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="240"><g id="g">${LINIE[ROLLEN[name] ? ROLLEN[name][0] : name]}</g></svg>`);
  const box = await p.evaluate(() => { const r = document.getElementById("g").getBBox(); return [r.x - 1, r.y - 1, r.width + 2, r.height + 2]; });
  for (const dark of [false, true]) {
    mkdirSync(`${ziel}/${dark ? "night" : "day"}`, { recursive: true });
    await p.setViewportSize({ width: 384, height: 384 });
    await p.setContent(`<body style="margin:0">${linie(name, 384, dark, box)}</body>`);
    await p.screenshot({ path: `${ziel}/${dark ? "night" : "day"}/i3d_${name.replaceAll("-", "_")}.png`, omitBackground: true });
  }
}
await b.close();
