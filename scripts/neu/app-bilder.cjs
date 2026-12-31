// Erzeugt die Bilder auf Nellos Seide aus der App von /neu (NeuApp.tsx):
// Rechner public/media/neu/app/{heute,plan,team,objekte}.webp (1600 × 1000).
// Die Handybilder handy-{heute,plan,team}.webp (780 × 1696) sind echte Aufnahmen der iPhone-App und entstehen nicht hier: Zweig pruefstand-iphone (06-hell, 54-hell) und website-bilder-ablage (plan.png).
// Braucht den laufenden Entwicklungsserver: node scripts/neu/app-bilder.cjs [http://localhost:3000]. Danach die Bilderwand neu bauen: node scripts/neu/wand.cjs
const { chromium } = require("playwright"), sharp = require("sharp"), path = require("path");
(async () => {
  const b = await chromium.launch();
  await Promise.all([[1400, 900, "[data-neu-fenster]", "", 1600, 1000]].map(async ([breit, hoch, ziel, vor, w, h]) => {
    // Bewegung aus: die App steht sofort groß da, die Vorführung läuft nicht.
    const c = await b.newContext({ viewport: { width: breit, height: hoch }, deviceScaleFactor: breit < 500 ? 3 : 2, reducedMotion: "reduce", locale: "de-DE" });
    const p = await c.newPage();
    await p.addInitScript(() => localStorage.setItem("schifta-consent", JSON.stringify({ v: 1, statistics: false, at: new Date().toISOString() })));
    await p.goto((process.argv[2] || "http://localhost:3000") + "/neu", { waitUntil: "load" });
    await p.addStyleTag({ content: `${ziel}{border-radius:0!important} [data-neu-fenster]{height:calc(var(--b) / 1.6)!important} [data-neu-kopf],[data-neu-app],.site-chat{display:none!important} :has(>[data-neu-telefon]){overflow:visible!important;height:auto!important;clip-path:none!important}` });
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
  }));
  await b.close();
})();
