/**
 * Erkennt in einer Nachricht, dass sich jemand krank meldet (Stefan,
 * 15.12.2026). Nur ein Vorschlag an die Person selbst: gemeldet wird erst, wenn
 * sie es antippt. Läuft ohne Modell, damit es sofort und in jedem Tarif geht.
 */
const YES = /\b(bin|ich'?m|i am|jestem|я)\b[^.!?]{0,28}\b(krank|erkältet|krankgeschrieben|arbeitsunfähig|sick|ill|chor[ay]|болен|больна|заболела?)\b|\b(krankgeschrieben|krankmeldung|liege flach|melde mich krank|muss mich krank|sick today|calling in sick|zwolnienie lekarskie|больничн)|\b(habe?|hab|got|mam|у меня)\b[^.!?]{0,20}\b(fieber|grippe|magen-?darm|migräne|fever|flu|gorączk|grypę|температура|грипп)/iu;
const NO = /\b(nicht|not|nie|не)\s+(mehr\s+)?(krank|sick|chor|бол)|wieder (gesund|fit|da)|bist du krank|ist (er|sie|\p{Lu}\p{L}+) krank|wer ist krank|\?\s*$/iu;
const DAYS = ["sonntag", "montag", "dienstag", "mittwoch", "donnerstag", "freitag", "samstag"];
const iso = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin" }).format(d);

export function detectSick(text: string, now = new Date()): { from: string; to: string } | null {
  const t = text.trim();
  if (t.length < 5 || t.length > 600 || NO.test(t) || !YES.test(t)) return null;
  const at = (n: number) => iso(new Date(now.getTime() + n * 86_400_000));
  const l = t.toLowerCase();
  const start = /\b(ab|erst) morgen\b|^morgen\b|\btomorrow\b|\bjutro\b|завтра/.test(l) && !/\bheute\b|\btoday\b/.test(l) ? 1 : 0;
  let end = start;
  const n = /(\d{1,2})\s*(tage?|days?|dni|д)/.exec(l);
  if (n) end = start + Math.max(0, Math.min(41, Number(n[1]) - 1));
  else if (/(zwei|2)\s*wochen/.test(l)) end = start + 13;
  else if (/(ganze|diese|eine) woche/.test(l)) {
    const wd = (now.getDay() + 6) % 7;
    end = Math.max(start, 4 - wd);
  } else {
    const m = new RegExp(`bis\\s+(?:einschließlich\\s+)?(${DAYS.join("|")})`).exec(l);
    if (m) end = Math.max(start, (DAYS.indexOf(m[1]) - now.getDay() + 7) % 7);
    else if (/heute und morgen/.test(l)) end = 1;
  }
  return { from: at(start), to: at(end) };
}
