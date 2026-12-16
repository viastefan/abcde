import ObjectIcon from "./ObjectIcon";
import Iris from "./Iris";

/**
 * Vorschau eines Objekts ohne eigenes Foto: das echte Luftbild von Google Maps an
 * seinem Standort, in der Mitte sein Zeichen als Nadel. Braucht keinen Schlüssel.
 * Nur mit Koordinaten oder Hausnummer, sonst stünde die Nadel irgendwo im Ort.
 */
export type Place = { name: string; address?: string | null; lat?: number; lng?: number };

export function placeQuery(p: Place): string {
  if (p.lat && p.lng) return `${p.lat.toFixed(6)},${p.lng.toFixed(6)}`;
  const a = (p.address || "").trim();
  return /[a-zäöüß].*\s\d/i.test(a) && !/^\d{4,5}\s\S+$/.test(a) ? a : "";
}
export const mapsLink = (p: Place) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(placeQuery(p) || `${p.name} ${p.address || ""}`.trim())}`;

export default function PlaceCover({ place, pin = 46, empty = 64 }: { place: Place; /** Größe der Nadel */ pin?: number; /** Größe des Zeichens, wenn kein Standort bekannt ist */ empty?: number }) {
  const q = placeQuery(place);
  // Noch kein Standort, kein Bild: Aven als runde, ruhig bewegte Punkte (Stefan, 16.12.2026).
  if (!q) return <span className="pc-aven" style={{ width: empty, height: empty }} aria-hidden><Iris size={empty} flow /></span>;
  return (
    <span className="pc" aria-hidden>
      <iframe src={`https://www.google.com/maps?q=${encodeURIComponent(q)}&z=19&t=k&hl=de&output=embed`} title="" tabIndex={-1} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
      {pin > 0 && <span className="pc-pin"><ObjectIcon name={place.name} size={pin} /></span>}
    </span>
  );
}
