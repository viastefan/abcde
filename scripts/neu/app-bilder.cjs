// Erzeugt die Bilder auf Nellos Seide aus der App im Fenster von /neu (NeuApp.tsx): public/media/neu/app/{heute,plan,team,objekte}.webp, je 1600 × 1000.
// Braucht den laufenden Entwicklungsserver: node scripts/neu/app-bilder.cjs [http://localhost:3000]. Danach die Bilderwand neu bauen: node scripts/neu/wand.cjs
const { chromium } = require("playwright"), sharp = require("sharp"), path = require("path");
(async () => {
  const b = await chromium.launch();
  // Bewegung aus: das Fenster steht sofort groß da, die Vorführung läuft nicht.
  const p = await (await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 2, reducedMotion: "reduce", locale: "de-DE" })).newPage();
  await p.goto((process.argv[2] || "http://localhost:3000") + "/neu", { waitUntil: "networkidle" });
  await p.getByRole("button", { name: /Nur notwendige|Alle akzeptieren/ }).first().click().catch(() => {});
  await p.addStyleTag({ content: "[data-neu-fenster]{border-radius:0!important} [data-neu-kopf],[data-neu-app],.site-chat,[class*=cookie],[class*=Cookie]{display:none!important}" });
  await p.evaluate(() => window.scrollTo(0, window.innerHeight * 1.4));
  await p.waitForTimeout(1200);
  const f = p.locator("[data-neu-fenster]");
  for (const n of ["heute", "plan", "team", "objekte"]) {
    await f.locator(`[data-ziel="n-${n}"]`).click();
    await p.mouse.move(2, 2);
    await p.waitForTimeout(700);
    await sharp(await f.screenshot()).resize(1600, 1000).webp({ quality: 84 }).toFile(path.join(__dirname, `../../public/media/neu/app/${n}.webp`));
  }
  await b.close();
})();
