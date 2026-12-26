/** Schreibt die Merkmale des Avatars für iPhone und Android und prüft sie gegen den Stil. Aufruf: npx tsx scripts/avatar-listen.ts */
import { readFileSync, writeFileSync } from "fs";
import { COLORS, PARTS, START } from "../src/lib/avatar/lists";
const NAME: Record<string, string> = { brows: "eyebrows", beard: "facialHair", hearing: "hearingAid" };
const def = JSON.parse(readFileSync("src/lib/avatar/jonna.json", "utf8")).components;
for (const [k, list] of Object.entries(PARTS)) {
  const real = Object.keys(def[NAME[k] || k].variants), mine = list.filter((x) => x !== "none");
  const off = [...mine.filter((x) => !real.includes(x)), ...real.filter((x) => !mine.includes(x))];
  if (off.length || new Set(mine).size !== mine.length) throw new Error(`${k}: ${off.join(", ") || "doppelt"}`);
}
const swift = (o: Record<string, string[]>) => Object.entries(o).map(([k, v]) => `        "${k}": [${v.map((x) => `"${x}"`).join(", ")}],`).join("\n");
writeFileSync("ios/Stundello/Design/AvatarLists.swift", `// Erzeugt von scripts/avatar-listen.ts. Nicht von Hand ändern.
enum AvatarLists {
    static let parts: [String: [String]] = [
${swift(PARTS)}
    ]
    static let colors: [String: [String]] = [
${swift(COLORS)}
    ]
    static let start: [String: String] = [${Object.entries(START).map(([k, v]) => `"${k}": "${v}"`).join(", ")}]
}
`);
const kt = (o: Record<string, string[]>) => Object.entries(o).map(([k, v]) => `        "${k}" to listOf(${v.map((x) => `"${x}"`).join(", ")}),`).join("\n");
writeFileSync("android/app/src/main/kotlin/de/schifta/app/ui/avatar/AvatarLists.kt", `package de.schifta.app.ui.avatar

/** Erzeugt von scripts/avatar-listen.ts. Nicht von Hand ändern. */
object AvatarLists {
    val parts: Map<String, List<String>> = mapOf(
${kt(PARTS)}
    )
    val colors: Map<String, List<String>> = mapOf(
${kt(COLORS)}
    )
    val start: Map<String, String> = mapOf(${Object.entries(START).map(([k, v]) => `"${k}" to "${v}"`).join(", ")})
}
`);
console.log("geschrieben");
