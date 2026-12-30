// Erzeugt public/media/neu/wand.webp aus wand.html.
const { chromium } = require("playwright"), sharp = require("sharp"), path = require("path");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2560, height: 1600 } });
  await p.goto("file://" + path.join(__dirname, "wand.html"), { waitUntil: "networkidle" });
  const png = await p.screenshot({ omitBackground: true });
  await b.close();
  await sharp(png).webp({ quality: 82 }).toFile(path.join(__dirname, "../../public/media/neu/wand-roh.webp")); // danach: python3 scripts/neu/farben.py wand
})();
