import Link from "next/link";

/**
 * KI-Konnektoren-Band (Startseite, 11.12.2026).
 *
 * Bewirbt die Konnektoren aus Bündel 13 groß: eigene KI verbinden
 * (Claude / ChatGPT / Muse), MCP-Steuerung, Master-Prompt.
 * Alle Fakten aus der Konnektoren-Seite (Bündel 13, ConnectorsView) —
 * nichts erfunden. Die Claude-Glyphe ist das verifizierte Asset von
 * Bündel 13 (public/connectors/claude-glyph.png, Original-Datei,
 * nicht nachgezeichnet); ChatGPT- und Muse-Darstellung wie dort:
 * schwarze Kachel mit Wortmarke bzw. „m" im Blau→Violett-Verlauf.
 */
const karten = [
  {
    name: "Claude",
    zeile: "Einstellungen → Connectors: eigenen Connector mit deiner MCP-Adresse anlegen.",
    logo: (
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F7F3EC] ring-1 ring-line">
        {/* Verifizierte Claude-Glyphe (Original-Asset von Bündel 13) */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/connectors/claude-glyph.png" alt="Claude" width={26} height={26} />
      </span>
    ),
  },
  {
    name: "ChatGPT",
    zeile: "Einstellungen → Apps & Connectors: MCP-Server mit deiner Adresse verbinden.",
    logo: (
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-black text-white">
        <span className="whitespace-nowrap text-[8px] font-bold tracking-tight">ChatGPT</span>
      </span>
    ),
  },
  {
    name: "Muse",
    zeile: "Settings → MCP: Server hinzufügen, Adresse und Token eintragen.",
    logo: (
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-fill ring-1 ring-line">
        <span className="bg-gradient-to-r from-[#4F7DF9] to-[#8B5CF6] bg-clip-text text-[15px] font-bold tracking-tight text-transparent">
          m
        </span>
      </span>
    ),
  },
];

export default function ConnectorsBand() {
  return (
    <section id="konnektoren" className="scroll-mt-28 py-16 sm:py-24">
      <p className="text-[13px] font-bold uppercase tracking-wide text-primary">Konnektoren</p>
      <h2 className="mt-3 max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
        Verbinde deine eigene KI.
      </h2>
      <p className="mt-5 max-w-2xl text-[16px] leading-[1.55] text-soft">
        Steuere Schifta direkt aus deinem Claude. Deine KI liest und plant live in Schifta:
        Pläne und Aufgaben, Zeiten und Kunden-Berichte — jede Aktion steht im Protokoll.
      </p>

      <div className="mt-12 grid gap-4 md:grid-cols-3">
        {karten.map((k) => (
          <article key={k.name} className="rounded-card p-7 ring-1 ring-line">
            <div className="flex items-center gap-3">
              {k.logo}
              <h3 className="text-section font-bold tracking-tight">{k.name}</h3>
            </div>
            <p className="mt-4 text-[15px] leading-[1.55] text-soft">{k.zeile}</p>
          </article>
        ))}
      </div>

      <p className="mt-10 max-w-2xl text-[16px] leading-[1.55] text-soft">
        Drei Schritte: Token erzeugen → MCP-Adresse eintragen → Master-Prompt einfügen.
        Der Master-Prompt liegt bereit — er erklärt deiner KI alles: die Werkzeuge,
        deine Rechte und dass sie vor Folgen erst fragt.
      </p>
      <Link
        href="/register"
        className="mt-7 inline-block rounded-full bg-primary px-7 py-3.5 text-[15px] font-semibold text-white transition hover:bg-primary/85"
      >
        Kostenlos starten &amp; verbinden
      </Link>
      <p className="mt-4 text-[13px] font-medium text-faint">
        Die Verbindung richtest du nach dem Start in deinen Einstellungen ein.
      </p>
    </section>
  );
}
