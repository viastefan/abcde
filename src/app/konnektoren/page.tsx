import { SbnKopf, SbnMehr } from "@/components/site/SeitenTeile";
import SeitenLd from "@/components/site/SeitenLd";
import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import BrandLogo, { BRAND_NAME } from "@/components/BrandLogo";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://www.stundello.de"
).replace(/\/$/, "");
const MCP_URL = `${SITE_URL}/api/mcp`;

export const metadata: Metadata = {
  title: `Konnektoren & MCP — deine KI mit Stundello verbinden — ${BRAND.name}`,
  description:
    "Verbinde Claude, ChatGPT, Gemini oder Muse mit Stundello: Adresse eintragen, bei Stundello anmelden, erlauben. Deine Rechte, jederzeit trennbar.",
  alternates: { canonical: "/konnektoren" },
  openGraph: {
    type: "website",
    url: "/konnektoren",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Konnektoren & MCP — ${BRAND.name}`,
    description: "Deine eigene KI steuert Stundello — per MCP, mit deinen Rechten, jederzeit widerrufbar.",
    images: [{ url: "/og-stundello.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const steps = [
  {
    nr: "1",
    title: "Adresse kopieren",
    text: "Die Adresse steht hier unten und in der App unter „KI verbinden“.",
  },
  {
    nr: "2",
    title: "In deiner KI eintragen",
    text: "Als eigenen Konnektor in Claude oder ChatGPT. In Gemini unter Connected Apps, Custom apps: Google schaltet das gerade nach und nach frei, offiziell bisher nur in den USA.",
  },
  {
    nr: "3",
    title: "Anmelden und erlauben",
    text: "Stundello öffnet sich, du meldest dich an und klickst auf Erlauben. Deine KI arbeitet direkt in deiner Firma: Einsätze planen, Aufgaben anlegen, Berichte erstellen. Jede Aktion läuft mit deinen Rechten und steht im Protokoll.",
  },
];

const tools = [
  { name: "schifta_team_list", text: "Team ansehen: Wer gehört zur Firma — Namen, Rollen, Kontakte." },
  { name: "schifta_schedule_list", text: "Einsätze lesen: Wer arbeitet wann und wo." },
  { name: "schifta_schedule_create", text: "Einsätze anlegen: Person, Objekt, Datum und Zeit — direkt im Plan." },
  { name: "schifta_tasks_list", text: "Aufgaben lesen: Was ist offen, was ist erledigt." },
  { name: "schifta_task_create", text: "Aufgaben anlegen: Titel, Objekt, Termin — zugewiesen ans Team." },
  { name: "schifta_chat_send", text: "Nachrichten senden: Ansagen ans Team über den Stundello-Chat." },
  { name: "schifta_times_list", text: "Zeiten lesen: Erfasste Arbeitszeiten je Person und Zeitraum." },
  { name: "schifta_report_create", text: "Berichte erstellen: Kunden-Bericht aus dem Protokoll erzeugen." },
];

const configSnippet = `{
  "mcpServers": {
    "schifta": {
      "url": "${MCP_URL}",
      "headers": {
        "Authorization": "Bearer DEIN-TOKEN"
      }
    }
  }
}`;

export default function KonnektorenPage() {
  return (
    <div className={siteScopeClass}>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <SeitenLd pfad="/konnektoren" name="Konnektoren" />
        <div className="sbn kon">
          <SbnKopf h1={<>Deine KI. Deine Firma. <span className="mpn-soft">Verbunden.</span></>} text="Stundello spricht MCP, den offenen Standard, mit dem Claude, ChatGPT, Gemini und Muse sicher mit deinen Firmendaten arbeiten. Du verbindest einmal, danach steuerst du Stundello aus deiner KI.">
            <Link href="/register?von=konnektoren" className="site-btn inline-flex h-12 items-center px-5 text-[15px] font-semibold">Kostenlos starten</Link>
            <Link href="/ki" className="sbn-link">Mehr zu Aven</Link>
          </SbnKopf>

          {/* Bühne: die KI-Programme laufen in Stundello zusammen */}
          <div className="kon-buehne site-keep" aria-hidden>
            <i className="kon-raster" />
            <div className="kon-logos">
              {(["claude", "openai", "meta", "cursor"] as const).map((id) => (
                <span key={id} className="kon-logo"><BrandLogo id={id} size={30} label={BRAND_NAME[id]} /><b>{BRAND_NAME[id]}</b></span>
              ))}
            </div>
            <span className="kon-linie" />
            <span className="kon-mitte">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/favicon-site.svg?v=83" alt="" width={36} height={36} />
              <b>Stundello</b><small>{MCP_URL}</small>
            </span>
          </div>

          <section className="sbn-sek">
            <h2>Einrichten in drei Schritten.</h2>
            <div className="sbn-k3">
              {steps.map((s) => (
                <article key={s.nr} className="sbn-karte">
                  <span className="mpn-zahl" aria-hidden>{s.nr}</span>
                  <h3>{s.title}</h3>
                  <p>{s.text}</p>
                </article>
              ))}
            </div>
            <div className="kon-code site-keep">
              <div className="kon-code-kopf">
                <b>Deine MCP-Konfiguration</b>
                <span>Server: {MCP_URL}</span>
              </div>
              <pre>{configSnippet}</pre>
              <p>Für Programme ohne Anmeldung, zum Beispiel Cursor oder Muse: Token in der App unter „KI verbinden“ erzeugen und hier einsetzen.</p>
            </div>
          </section>

          <section className="sbn-sek">
            <h2>Acht Werkzeuge für deine KI.</h2>
            <p className="kon-p">Kein Vollzugriff, keine Hintertür: Deine KI bekommt genau diese Werkzeuge. Jede Aktion läuft mit deinen Rechten und steht im Protokoll.</p>
            <div className="sbn-k3 kon-k2">
              {tools.map((t) => {
                const [kurz, ...rest] = t.text.split(": ");
                return (
                  <article key={t.name} className="sbn-karte">
                    <code>{t.name}</code>
                    <h3>{kurz}</h3>
                    <p>{rest.join(": ")}</p>
                  </article>
                );
              })}
            </div>
          </section>

          <section className="sbn-sek">
            <h2>Deine Regeln. <span className="mpn-soft">Deine Schlüssel.</span></h2>
            <div className="sbn-k3 kon-zwei">
              <article className="sbn-karte">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons3d/bunt/schluessel.png" alt="" width={48} height={48} loading="lazy" />
                <h3>Eigener KI-Schlüssel (BYOK)</h3>
                <p>Für den eingebauten Assistenten kannst du in den Einstellungen deinen eigenen Anthropic-Schlüssel hinterlegen. Dann läuft die App-KI über dein Konto. Der Schlüssel wird serverseitig verwahrt und nie im Klartext angezeigt.</p>
              </article>
              <article className="sbn-karte">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/icons3d/bunt/kontrolle.png" alt="" width={48} height={48} loading="lazy" />
                <h3>Sicher per Design</h3>
                <p>Deine KI darf, was du darfst, nicht mehr. Widerruf mit einem Klick in den Einstellungen, ab dann ist die Verbindung getrennt. Jede Werkzeug-Aktion wird protokolliert und ist fälschungssicher verkettet.</p>
              </article>
            </div>
          </section>
          <SbnMehr links={[["/sicherheit", "Sicherheit und Garantie"], ["/ki", "Aven"], ["/daten", "Wo deine Daten liegen"]]} />
        </div>

        <CtaBand
          title="Einmal verbinden. Ab dann per Satz steuern."
          text="Kostenlos starten, Token erstellen, KI verbinden. In wenigen Minuten erledigt."
        />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
