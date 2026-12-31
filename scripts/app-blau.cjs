/**
 * Ein Blau für die eingebetteten Bereiche der Android-App (Stefan: unser Blau ist #1F7AF0). In den Gestaltungsdateien der Web-App steht das helle
 * Blau an über 250 Stellen als fester Wert. Hier bekommt jede davon einen Platzhalter mit genau diesem Wert als Vorgabe: im Browser ändert sich
 * nichts, `html.embed` (styles/embed.css) setzt den Platzhalter auf das App-Blau. Die Website (website.css) bleibt unberührt.
 */
const TONE = [["#4b9bf0", "--bb"], ["#4b93e2", "--bbd"]];
module.exports = () => ({
  postcssPlugin: "app-blau",
  OnceExit(root, { result }) {
    if (/website\.css|\.module\.css/.test(String(result.opts.from || ""))) return;
    root.walkDecls((d) => {
      if (d.prop.startsWith("--") && /^--(haupt|bb)/.test(d.prop)) return;
      for (const [hex, name] of TONE) if (d.value.toLowerCase().includes(hex)) d.value = d.value.replace(new RegExp(hex, "gi"), `var(${name}, ${hex})`);
    });
  },
});
module.exports.postcss = true;
