// Erzeugt public/media/neu/fenster.webp: das fertige App-Fenster als Bild für die Verwandlung. Vorher die Website lokal starten (Port 3100).
const { chromium } = require("playwright"), sharp = require("sharp"), path = require("path");
(async () => {
  const b = await chromium.launch();
  const p = await (await b.newContext({ viewport: { width: 1360, height: 960 }, deviceScaleFactor: 1.6, locale: "de-DE", reducedMotion: "reduce" })).newPage();
  await p.goto("http://localhost:3100/neu", { waitUntil: "load" });
  const f = p.locator("[data-ziel]").first();
  await p.addStyleTag({ content: "body>*:not(:has([data-ziel])){display:none!important}main section{visibility:hidden!important}[data-ziel]{opacity:1!important;border-radius:0!important;box-shadow:none!important}canvas{display:none!important}" });
  await p.waitForTimeout(1500);
  const png = await f.screenshot();
  await b.close();
  await sharp(png).webp({ quality: 86 }).toFile(path.join(__dirname, "../../public/media/neu/fenster.webp"));
})();
