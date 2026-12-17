/** Zeitstempel in Protokoll-Sätzen lesbar machen. Der gespeicherte Satz (und seine Prüfsumme) bleibt unverändert. */
export function readableSummary(text: string): string {
  return text.replace(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z/g, (iso) =>
    new Date(iso).toLocaleString("de-DE", { timeZone: "Europe/Berlin", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) + " Uhr",
  );
}
