// Erzeugt die Bilder auf Nellos Seide aus der App von /neu (NeuApp.tsx):
// Rechner public/media/neu/app/{heute,plan,team,objekte}.webp (1600 × 1000), Handy public/media/neu/app/handy-{…}.webp (780 × 1688).
// Braucht den laufenden Entwicklungsserver: node scripts/neu/app-bilder.cjs [http://localhost:3000]. Danach die Bilderwand neu bauen: node scripts/neu/wand.cjs
const { chromium } = require("playwright"), sharp = require("sharp"), path = require("path");
(async () => {
  const b = await chromium.launch();
  for (const [breit, hoch, ziel, vor, w, h] of [[1400, 900, "[data-neu-fenster]", "", 1600, 1000], [390, 844, "[data-neu-telefon]", "handy-", 780, 1688]]) {
    // Bewegung aus: die App steht sofort groß da, die Vorführung läuft nicht.
    const c = await b.newContext({ viewport: { width: breit, height: hoch }, deviceScaleFactor: breit < 500 ? 3 : 2, reducedMotion: "reduce", locale: "de-DE" });
    const p = await c.newPage();
    await p.goto((process.argv[2] || "http://localhost:3000") + "/neu", { waitUntil: "networkidle" });
    await p.getByRole("button", { name: /Nur notwendige|Alle akzeptieren/ }).first().click().catch(() => {});
    await p.addStyleTag({ content: `${ziel}{border-radius:0!important} [data-neu-kopf],[data-neu-app],.site-chat{display:none!important}` });
    await p.evaluate(() => window.scrollTo(0, window.innerHeight * 1.4));
    await p.waitForTimeout(1200);
    const f = p.locator(ziel);
    for (const n of ["heute", "plan", "team", "objekte"]) {
      await f.locator(`[data-ziel="n-${n}"]`).click();
      await p.mouse.move(2, 2);
      await p.waitForTimeout(700);
      await sharp(await f.screenshot()).resize(w, h).webp({ quality: 84 }).toFile(path.join(__dirname, `../../public/media/neu/app/${vor}${n}.webp`));
    }
    await c.close();
  }
  await b.close();
})();
