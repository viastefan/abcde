// Große Zeichen für das iPhone als Vektor (`gross-<name>`), kräftigerer Strich. Sie werden in die Fläche eingelassen (Design/SunkIcon.swift).
// Aufruf: node scripts/zeichen/gross.mjs
import { mkdirSync, writeFileSync } from "fs";
import { LINIE } from "./linie/linie.mjs";
const Z = "ios/Stundello/Assets.xcassets";
for (const [name, roh] of Object.entries(LINIE)) {
  const dir = `${Z}/gross-${name}.imageset`;
  mkdirSync(dir, { recursive: true });
  const body = roh.replaceAll("currentColor", "#000000");
  writeFileSync(`${dir}/gross-${name}.svg`, `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="-1 -1 26 26" fill="none" stroke="#000000" stroke-width="2.7" stroke-linecap="round" stroke-linejoin="round">${body}</svg>\n`);
  writeFileSync(`${dir}/Contents.json`, JSON.stringify({ images: [{ filename: `gross-${name}.svg`, idiom: "universal" }], info: { author: "xcode", version: 1 }, properties: { "preserves-vector-representation": true, "template-rendering-intent": "template" } }, null, 2) + "\n");
}
