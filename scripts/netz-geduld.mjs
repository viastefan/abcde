/**
 * Für lange Prüfungen gegen `next dev`: node --import ./scripts/netz-geduld.mjs scripts/e2e-core-flow.mjs
 * Der Entwicklungs-Server startet sich selbst neu, sobald sein Speicher knapp wird (bei vielen Routen nach ein paar Minuten).
 * Eine Prüfung bricht dann mitten im Lauf mit ECONNRESET ab, obwohl nichts kaputt ist. Hier wartet jeder Abruf, bis er zurück ist.
 * Die Daten liegen auf der Platte, die Anmeldungen bleiben gültig. Nur der eigene Rechner, nie eine echte Adresse.
 */
const real = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  const host = new URL(typeof url === "string" || url instanceof URL ? url : url.url).hostname;
  if (!["localhost", "127.0.0.1"].includes(host)) throw new Error(`Prüfungen laufen nur lokal, nicht gegen ${host}`);
  for (let i = 0; ; i += 1) {
    try {
      return await real(url, init);
    } catch (e) {
      const code = e?.cause?.code || "";
      if (i >= 90 || !["ECONNRESET", "ECONNREFUSED", "UND_ERR_SOCKET", "EPIPE"].includes(code)) throw e;
      if (i === 0) console.log(`…     Server startet neu (${code})`);
      await new Promise((r) => setTimeout(r, 1000));
    }
  }
};
