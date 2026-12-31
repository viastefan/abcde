import { createHmac, randomBytes, timingSafeEqual } from "crypto";

/** Einmal-Codes einer Authenticator-App (RFC 6238: SHA-1, 6 Ziffern, 30 Sekunden). Prüfung: scripts/betreiber-check.ts */
const ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP = 30;

export function newSecret(): string {
  const raw = randomBytes(20);
  let bits = "", out = "";
  for (const b of raw) bits += b.toString(2).padStart(8, "0");
  for (let i = 0; i + 5 <= bits.length; i += 5) out += ABC[parseInt(bits.slice(i, i + 5), 2)];
  return out;
}
function bytes(secret: string): Buffer {
  let bits = "";
  for (const c of secret.toUpperCase().replace(/[^A-Z2-7]/g, "")) bits += ABC.indexOf(c).toString(2).padStart(5, "0");
  return Buffer.from((bits.match(/.{8}/g) || []).map((b) => parseInt(b, 2)));
}
export function codeAt(secret: string, step: number): string {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = createHmac("sha1", bytes(secret)).update(msg).digest(), at = h[h.length - 1] & 15;
  return String((h.readUInt32BE(at) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
/**
 * Passt der Code? Gibt den Zeitschritt zurück, sonst null. Ein Schritt davor und danach gilt auch (Uhr des Handys). `after`: letzter
 * benutzter Schritt, damit derselbe Code nie zweimal geht.
 */
export function checkTotp(secret: string, code: string, after = 0, now = Date.now()): number | null {
  if (!/^\d{6}$/.test(code)) return null;
  const step = Math.floor(now / 1000 / STEP);
  let hit: number | null = null;
  for (const s of [step - 1, step, step + 1]) {
    // Immer alle drei rechnen: die Dauer verrät nichts.
    const same = timingSafeEqual(Buffer.from(codeAt(secret, s)), Buffer.from(code));
    if (same && s > after) hit = s;
  }
  return hit;
}
export const totpUri = (secret: string, account: string) =>
  `otpauth://totp/${encodeURIComponent(`Stundello Betreiber:${account}`)}?secret=${secret}&issuer=${encodeURIComponent("Stundello Betreiber")}&algorithm=SHA1&digits=6&period=30`;
