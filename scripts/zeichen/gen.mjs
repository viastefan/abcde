// Rendert alle Zeichen hell und dunkel mit 576 px nach /tmp/zeichen. verteilen.py legt sie in Web, iPhone und Android ab.
import { createRequire } from "node:module";
import fs from "node:fs";
import { ICONS, svg } from "./zeichen.mjs";
const { chromium } = createRequire(process.env.PW || import.meta.url)("playwright");
fs.mkdirSync("/tmp/zeichen", { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME });
const p = await b.newPage({ viewport: { width: 576, height: 576 } });
for (const name of Object.keys(ICONS)) for (const dark of [0, 1]) {
  await p.setContent(`<body style="margin:0;background:transparent">${svg(name, 576, !!dark)}</body>`);
  await p.screenshot({ path: `/tmp/zeichen/${name}-${dark ? "dark" : "light"}.png`, omitBackground: true });
}
await b.close();
