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
      // eslint-disable-next-line @next/next/no-img-element
      <img src="/connectors/claude-glyph.png" alt="Claude" width={44} height={44} />
    ),
  },
  {
    name: "ChatGPT",
    zeile: "Einstellungen → Apps & Connectors: MCP-Server mit deiner Adresse verbinden.",
    logo: (
      <svg width="42" height="42" viewBox="0 0 24 24" fill="currentColor" className="text-ink" role="img" aria-label="ChatGPT">
        <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
      </svg>
    ),
  },
  {
    name: "Muse",
    zeile: "Settings → MCP: Server hinzufügen, Adresse und Token eintragen.",
    logo: (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="currentColor" className="text-ink" role="img" aria-label="Muse">
        <path d="M11.503.131 1.891 5.678a.84.84 0 0 0-.42.726v11.188c0 .3.162.575.42.724l9.609 5.55a1 1 0 0 0 .998 0l9.61-5.55a.84.84 0 0 0 .42-.724V6.404a.84.84 0 0 0-.42-.726L12.497.131a1.01 1.01 0 0 0-.996 0M2.657 6.338h18.55c.263 0 .43.287.297.515L12.23 22.918c-.062.107-.229.064-.229-.06V12.335a.59.59 0 0 0-.295-.51l-9.11-5.257c-.109-.063-.064-.23.061-.23" />
      </svg>
    ),
  },
];

export default function ConnectorsBand() {
  return (
    <section id="konnektoren" className="scroll-mt-28 py-16 sm:py-24">
      <h2 className="max-w-3xl text-4xl font-bold leading-[1.05] tracking-tight sm:text-6xl">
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
