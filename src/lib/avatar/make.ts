/**
 * Avatar statt Foto (Stefan, 26.12.2026, 13:52): aus Merkmalen gebaut, selbst gestaltet oder aus dem eigenen Foto abgeleitet.
 * Gezeichnet wird mit DiceBear (github.com/dicebear/dicebear, MIT), Stil „Jonna" (CC0, frei auch für Firmen): `jonna.json` liegt hier,
 * nichts wird bei fremden Diensten geholt. Die Listen in den Apps kommen aus `scripts/avatar-listen.ts`.
 */
import { Avatar, Style } from "@dicebear/core";
import jonna from "./jonna.json";
import { COLORS, PARTS, SHEET_COLUMNS, START, type Make } from "./lists";

const style = new Style(jonna as never);

/** Nur bekannte Merkmale und Farben kommen durch, alles andere fällt auf den Anfang zurück. */
export function cleanMake(v: unknown): Make {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  return Object.fromEntries(Object.entries({ ...PARTS, ...COLORS }).map(([k, list]) => [k, typeof o[k] === "string" && list.includes(o[k] as string) ? (o[k] as string) : START[k]]));
}

const one = (name: string, v: string) => (v === "none" ? { [`${name}Probability`]: 0 } : { [`${name}Variant`]: [v], [`${name}Probability`]: 100 });
/** Ausschnitt fürs Gesicht: Nase, Augen und Brille erkennt man sonst in kleinen Kacheln nicht. */
const FACE = new Set(["eyes", "brows", "nose", "mouth", "details", "beard", "glasses", "earrings", "hearing"]);

export function svgOf(m: Make, close = false): string {
  const hex = (k: string) => [`#${m[k]}`];
  const svg = new Avatar(style, {
    seed: "stundello",
    hairVariant: [m.hair], headVariant: [m.head], eyesVariant: [m.eyes], noseVariant: [m.nose], mouthVariant: [m.mouth], clothesVariant: [m.clothes], bustVariant: [m.bust],
    ...one("eyebrows", m.brows), ...one("details", m.details), ...one("facialHair", m.beard), ...one("glasses", m.glasses), ...one("earrings", m.earrings), ...one("hearingAid", m.hearing),
    skinColor: hex("skin"), hairColor: hex("hairColor"), headwearColor: hex("headwear"), clothesColor: hex("clothesColor"), accentColor: hex("accent"), glassesColor: hex("glassesColor"), backgroundColor: hex("background"),
  } as never).toString();
  return close ? svg.replace('viewBox="0 0 200 200"', 'viewBox="45 30 110 110"') : svg;
}

export async function pngOf(m: Make, size: number): Promise<Buffer> {
  const sharp = (await import("sharp")).default;
  return sharp(Buffer.from(svgOf(m)), { density: Math.min(400, Math.ceil((72 * size) / 200)) }).resize(size, size).png({ compressionLevel: 9 }).toBuffer();
}

/** Alle Möglichkeiten eines Merkmals auf einem Bild, je Kachel das eigene Gesicht damit. Ein Abruf statt fünfzig. */
export async function sheetOf(m: Make, part: string, cell: number): Promise<Buffer> {
  const sharp = (await import("sharp")).default, list = PARTS[part];
  const tiles = await Promise.all(list.map(async (v, i) => ({
    input: await sharp(Buffer.from(svgOf({ ...m, [part]: v }, FACE.has(part))), { density: Math.ceil((72 * cell) / (FACE.has(part) ? 110 : 200)) }).resize(cell, cell).png().toBuffer(),
    left: (i % SHEET_COLUMNS) * cell, top: Math.floor(i / SHEET_COLUMNS) * cell,
  })));
  return sharp({ create: { width: SHEET_COLUMNS * cell, height: Math.ceil(list.length / SHEET_COLUMNS) * cell, channels: 3, background: `#${m.background}` } }).composite(tiles).png({ palette: true, quality: 90 }).toBuffer();
}
