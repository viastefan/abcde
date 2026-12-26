// Linien-Zeichen nur für das iPhone neu erzeugen, alle auf dieselbe sichtbare Größe gebracht (26.12.2026).
// Aufruf: CHROME=<pfad> PW=<pfad zu playwright-core> node scripts/zeichen/ios.mjs
import { mkdirSync, writeFileSync, existsSync } from "fs";
import { LINIE, ROLLEN, linie } from "./linie/linie.mjs";
const { chromium } = await import(process.env.PW || "playwright-core");
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ viewport: { width: 400, height: 400 } });
const Z = "ios/Stundello/Assets.xcassets";
for (const name of [...Object.keys(LINIE), ...Object.keys(ROLLEN)]) {
  const roh = LINIE[ROLLEN[name] ? ROLLEN[name][0] : name];
  await p.setContent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="240"><g id="g">${roh}</g></svg>`);
  const box = await p.evaluate(() => { const r = document.getElementById("g").getBBox(); return [r.x - 1, r.y - 1, r.width + 2, r.height + 2]; });
  const dir = `${Z}/i3d-${name}.imageset`;
  mkdirSync(dir, { recursive: true });
  for (const [mode, dark] of [["light", false], ["dark", true]]) for (const n of [2, 3]) {
    const px = 96 * n;
    await p.setViewportSize({ width: px, height: px });
    await p.setContent(`<body style="margin:0">${linie(name, px, dark, box)}</body>`);
    await p.screenshot({ path: `${dir}/${name}-${mode}@${n}x.png`, omitBackground: true });
  }
  if (!existsSync(`${dir}/Contents.json`)) {
    const d = [{ appearance: "luminosity", value: "dark" }];
    writeFileSync(`${dir}/Contents.json`, JSON.stringify({ images: [1, 2, 3].flatMap((n) => [
      { ...(n > 1 ? { filename: `${name}-light@${n}x.png` } : {}), idiom: "universal", scale: `${n}x` },
      { appearances: d, ...(n > 1 ? { filename: `${name}-dark@${n}x.png` } : {}), idiom: "universal", scale: `${n}x` },
    ]), info: { author: "xcode", version: 1 } }, null, 2) + "\n");
  }
}
await b.close();
