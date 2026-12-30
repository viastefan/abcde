// Erzeugt public/media/neu/wand.webp aus wand.html. Mit "fotos": public/media/neu/wand-fotos.webp aus wand-fotos.html.
const { chromium } = require("playwright"), sharp = require("sharp"), path = require("path");
(async () => {
  const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 2560, height: 1600 } });
  await p.goto("file://" + path.join(__dirname, process.argv[2] === "fotos" ? "wand-fotos.html" : "wand.html"), { waitUntil: "networkidle" });
  const png = await p.screenshot({ omitBackground: true });
  await b.close();
  await sharp(png).webp({ quality: 82 }).toFile(path.join(__dirname, process.argv[2] === "fotos" ? "../../public/media/neu/wand-fotos.webp" : "../../public/media/neu/wand.webp"));
})();
