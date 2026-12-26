import { PARTS } from "@/lib/avatar/lists";
import { cleanMake, pngOf, sheetOf } from "@/lib/avatar/make";

/**
 * Avatar als Bild: GET /api/avatar?hair=bob&skin=f2ba8f&… (&size=512). Mit `sheet=hair` alle Möglichkeiten dieses Merkmals auf einem
 * Bild, vier nebeneinander. Enthält nur gewählte Merkmale aus festen Listen, keine Angaben zu einer Person, darum ohne Anmeldung und
 * dauerhaft zwischenspeicherbar.
 */
export async function GET(req: Request) {
  const q = Object.fromEntries(new URL(req.url).searchParams);
  const make = cleanMake(q), ask = Number(q.size) || 512;
  const size = [128, 256, 512].reduce((a, b) => (Math.abs(b - ask) < Math.abs(a - ask) ? b : a));
  const png = q.sheet && PARTS[q.sheet] ? await sheetOf(make, q.sheet, 200) : await pngOf(make, size);
  return new Response(new Uint8Array(png), { headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable" } });
}
