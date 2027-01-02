// Rendert den körnigen Farbverlauf als Bilder für alle Stellen ohne Bewegung: node scripts/neu/korn.cjs [name …] -> public/media/neu/korn/<name>.webp
// Paletten und Shader stehen in src/lib/korn.ts. Nach einer Änderung hier neu rendern und `?v=` in den CSS-Dateien hochzählen.
const { chromium } = require("playwright"), ts = require("typescript"), sharp = require("sharp"), fs = require("fs"), path = require("path"), R = path.join(__dirname, "../..");
// Name: Palette, Breite, Höhe, Zeitpunkt im Lauf (0 bis 15), Güte
const BILDER = { ultra: ["ultra", 1000, 670, 1, 62], kasten: ["kasten", 900, 1080, 0, 62], himmel: ["himmel", 1800, 1125, 13.5, 64], "himmel-h": ["himmel", 860, 1290, 1.5, 64], leiste: ["leiste", 520, 1500, 1.5, 72], zart: ["zart", 900, 480, 10.5, 74], blau: ["blau", 1500, 900, 13.4, 70], tief: ["tief", 1000, 670, 1, 60] };
(async () => {
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage(); p.on("pageerror", (e) => console.log(e.message));
  const js = ts.transpileModule(fs.readFileSync(path.join(R, "src/lib/korn.ts"), "utf8"), { compilerOptions: { module: "ESNext", target: "ES2020" } }).outputText;
  await p.setContent("<canvas></canvas>");
  for (const [name, [art, w, h, t, q]] of Object.entries(BILDER)) {
    if (process.argv.length > 2 && !process.argv.includes(name)) continue;
    const url = await p.evaluate(async ([js, art, w, h, t]) => { const m = await import(URL.createObjectURL(new Blob([js], { type: "text/javascript" }))), c = document.querySelector("canvas"); c.width = w; c.height = h; if (!m.grund(c, m.KORN[art], t)) throw new Error("kein WebGL"); return c.toDataURL("image/png"); }, [js, art, w, h, t]);
    const ziel = path.join(R, "public/media/neu/korn", name + ".webp"); await sharp(Buffer.from(url.split(",")[1], "base64")).webp({ quality: q, effort: 6 }).toFile(ziel); console.log(name, `${w}×${h}`, Math.round(fs.statSync(ziel).size / 1024) + " KB");
  }
  await b.close();
})();
