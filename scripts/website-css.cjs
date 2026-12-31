/**
 * PostCSS-Schritt nach Tailwind (postcss.config.mjs), Stefan, 31.12.2026: „schneller laden bei jedem Browser".
 *
 * 1. `src/app/website.css` ist globals.css, aber nur mit dem Teil, den die Website braucht. Jede Website-Seite lud vorher die ganze
 *    Gestaltung der App mit (2,5 MB, 350 KB gepackt, vor dem ersten Bild). Der Auszug entsteht bei jedem Bauen neu: Von allen Seiten der
 *    Website aus werden die Importe verfolgt; eine Regel bleibt, sobald ihre Klassen in einer dieser Dateien als Wort vorkommen. Im
 *    Zweifel bleibt sie. Zusammengesetzte Namen (`si-${name}`, `${x}-auf`) zählen über ihren festen Teil.
 * 2. Ketten wie `:not(#_0):not(#_1)…` werden zu einem gleich starken `:not(#_#_…)` gekürzt. Das gilt für alle Dateien und ändert nichts am Aussehen.
 *
 * Welche Ordner zur App gehören, steht in APP. Jeder Ordner in src/app hat ein layout.tsx mit seiner Gestaltung (geprüft von scripts/stil-check.mjs).
 */
const fs = require("fs");
const path = require("path");

const WURZEL = path.join(__dirname, "..");
const SRC = path.join(WURZEL, "src");
/** Ordner in src/app mit voller Gestaltung (globals.css). Alles andere ist Website. */
const APP = ["anfragen", "app", "archiv", "betreiber", "demo-start", "einladung", "marktplatz", "neu", "passwort-setzen", "pruefen", "r", "start2", "verbinden", "wunschliste"];

function dateien(dir, liste = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) dateien(p, liste);
    else if (/\.tsx?$/.test(e.name)) liste.push(p);
  }
  return liste;
}

function ziel(von, name) {
  const b = name.startsWith("@/") ? path.join(SRC, name.slice(2)) : name.startsWith(".") ? path.resolve(path.dirname(von), name) : "";
  if (!b) return "";
  return [b, `${b}.ts`, `${b}.tsx`, path.join(b, "index.ts"), path.join(b, "index.tsx")].find((x) => fs.existsSync(x) && fs.statSync(x).isFile()) || "";
}

/** Alle Dateien, die eine Website-Seite direkt oder über Umwege lädt. */
function websiteDateien() {
  const app = path.join(SRC, "app"), gesehen = new Set();
  const offen = dateien(app).filter((f) => /(page|layout|loading|error|not-found|template)\.tsx$/.test(f) && !APP.includes(path.relative(app, f).split(path.sep)[0]));
  while (offen.length) {
    const f = offen.pop();
    if (gesehen.has(f)) continue;
    gesehen.add(f);
    for (const m of fs.readFileSync(f, "utf8").matchAll(/(?:from\s*|import\s*\(?\s*)["']([^"']+)["']/g)) {
      const z = ziel(f, m[1]);
      if (/\.tsx?$/.test(z)) offen.push(z);
    }
  }
  return [...gesehen];
}

function woerter(liste) {
  const wort = new Set(), anfang = new Set(), ende = new Set();
  for (const f of liste) {
    const t = fs.readFileSync(f, "utf8");
    for (const m of t.matchAll(/[A-Za-z0-9_][A-Za-z0-9_-]*/g)) wort.add(m[0]);
    for (const m of t.matchAll(/([A-Za-z_][\w-]*-)(?:\$\{|["'`]\s*\+)/g)) anfang.add(m[1]);
    for (const m of t.matchAll(/(?:\}|\+\s*["'`])(-[\w-]+)/g)) ende.add(m[1]);
  }
  const a = [...anfang], e = [...ende];
  return (k) => wort.has(k) || a.some((x) => k.startsWith(x)) || e.some((x) => k.endsWith(x));
}

/** Zerlegt an Kommas, die nicht in Klammern stehen. */
function teile(s) {
  const r = []; let tief = 0, ab = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") i++;
    else if (c === "(" || c === "[") tief++;
    else if (c === ")" || c === "]") tief--;
    else if (c === "," && !tief) { r.push(s.slice(ab, i)); ab = i + 1; }
  }
  r.push(s.slice(ab));
  return r;
}

/** Kann diese Auswahl auf der Website je zutreffen? :not() zählt nie dagegen, bei :is/:where/:has genügt eine Möglichkeit. */
function lebt(s, kennt) {
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") { i++; continue; }
    if (c === "[") { const z = s.indexOf("]", i); if (z < 0) return true; i = z; continue; }
    if (c === ":") {
      const f = /^::?([\w-]+)\(/.exec(s.slice(i, i + 40));
      if (!f) continue;
      let tief = 0, z = i + f[0].length - 1;
      const ab = z + 1;
      for (; z < s.length; z++) { if (s[z] === "\\") z++; else if (s[z] === "(") tief++; else if (s[z] === ")" && !--tief) break; }
      if (/^(is|where|has|-webkit-any|-moz-any|matches)$/.test(f[1]) && !teile(s.slice(ab, z)).some((x) => lebt(x, kennt))) return false;
      i = z; continue;
    }
    if (c === ".") {
      const k = /^\.((?:[\w-]|\\.|[^\x00-\x7f])+)/.exec(s.slice(i));
      if (!k) continue;
      i += k[0].length - 1;
      // Tailwind-Namen mit Sonderzeichen (w-\[10px\], hover\:x): jeder feste Teil muss vorkommen.
      if (k[1].includes("\\") ? !k[1].split(/\\./).map((x) => x.replace(/^-+/, "")).filter(Boolean).every((x) => kennt(x) || /^\d/.test(x)) : !kennt(k[1].replace(/^-+/, ""))) return false;
    }
  }
  return true;
}

const KETTE = /(?::not\(#_+\d*\)){2,}/g;
const kurz = (s) => s.replace(KETTE, (m) => `:not(${"#_".repeat(m.split(":not(").length - 1)})`);

const plugin = () => ({
  postcssPlugin: "stundello-website-css",
  OnceExit(root, { result }) {
    const website = path.basename(result.opts.from || "") === "website.css";
    const kennt = website ? woerter(websiteDateien()) : null;
    root.walkRules((r) => {
      if (r.parent.type === "atrule" && /keyframes$/.test(r.parent.name)) return;
      if (r.selector.includes(":not(#_")) r.selector = kurz(r.selector);
      if (!kennt) return;
      // Verschachtelte Regeln (&) hängen an ihrer Elternregel: nur ihr eigener Teil wird geprüft.
      const alle = teile(r.selector), da = alle.filter((s) => lebt(s, kennt));
      if (!da.length) r.remove();
      else if (da.length < alle.length) r.selector = da.join(",");
    });
    if (!kennt) return;
    let weg;
    do { weg = 0; root.walk((n) => { if (n.nodes && !n.nodes.length && !(n.type === "atrule" && n.name === "layer")) { n.remove(); weg++; } }); } while (weg);
    // Bewegungen, die niemand mehr abruft
    const namen = [];
    root.walkDecls((d) => { if (/animation|^--/.test(d.prop)) namen.push(d.value); });
    const text = namen.join(" ");
    root.walkAtRules(/keyframes$/, (a) => { if (!kennt(a.params) && !new RegExp(`(^|[^\\w-])${a.params}([^\\w-]|$)`).test(text)) a.remove(); });
  },
});
plugin.postcss = true;
module.exports = plugin;
module.exports.APP = APP;
module.exports.websiteDateien = websiteDateien;
