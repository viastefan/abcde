// Erzeugt public/media/neu/wand.webp aus wand.html.
const { chromium } = require("playwright"), sharp = require("sharp"), path = require("path");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1920, height: 1280 } });
  await p.goto("file://" + path.join(__dirname, "wand.html"), { waitUntil: "networkidle" });
  const png = await p.screenshot();
  await b.close();
  await sharp(png).webp({ quality: 82 }).toFile(path.join(__dirname, "../../public/media/neu/wand.webp"));
})();
