import type { Metadata } from "next";
import Link from "next/link";
import { BRAND } from "@/lib/brand";
import { CtaBand, PageHero, SiteFooter, SiteHeader, siteScopeClass } from "@/components/SiteChrome";
import BrandLogo, { BRAND_NAME } from "@/components/BrandLogo";
import SiteChat from "@/components/SiteChat";

const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || "https://cleum.vercel.app"
).replace(/\/$/, "");
const MCP_URL = `${SITE_URL}/api/mcp`;

export const metadata: Metadata = {
  title: `Konnektoren & MCP — deine KI mit Schifta verbinden — ${BRAND.name}`,
  description:
    "Verbinde Claude, ChatGPT oder Muse per MCP mit deinen Schifta-Daten: Token in den Einstellungen erstellen, Adresse + Token einfügen, verbunden. Acht Werkzeuge, deine Rechte, jederzeit widerrufbar.",
  alternates: { canonical: "/konnektoren" },
  openGraph: {
    type: "website",
    url: "/konnektoren",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Konnektoren & MCP — ${BRAND.name}`,
    description: "Deine eigene KI steuert Schifta — per MCP, mit deinen Rechten, jederzeit widerrufbar.",
    images: [{ url: "/og-image.png", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const steps = [
  {
    nr: "1",
    title: "Token erstellen",
    text: "In der Schifta-App: Einstellungen → Verbinde deine KI → Token erstellen. Der Token gilt nur für deine Firma und deine Rechte — und wird nur einmal angezeigt.",
  },
  {
    nr: "2",
    title: "Adresse + Token einfügen",
    text: "In deiner KI (z. B. Claude oder Muse) die MCP-Server-Adresse von Schifta eintragen und den Token als Bearer-Zugang hinterlegen — unten steht die fertige Konfiguration zum Kopieren.",
  },
  {
    nr: "3",
    title: "Verbunden — loslegen",
    text: "Deine KI sieht jetzt acht Schifta-Werkzeuge und arbeitet direkt in deiner Firma: Einsätze planen, Aufgaben anlegen, Berichte erstellen. Jede Aktion läuft mit deinen Rechten und steht im Protokoll.",
  },
];

const tools = [
  { name: "schifta_team_list", text: "Team ansehen: Wer gehört zur Firma — Namen, Rollen, Kontakte." },
  { name: "schifta_schedule_list", text: "Einsätze lesen: Wer arbeitet wann und wo." },
  { name: "schifta_schedule_create", text: "Einsätze anlegen: Person, Objekt, Datum und Zeit — direkt im Plan." },
  { name: "schifta_tasks_list", text: "Aufgaben lesen: Was ist offen, was ist erledigt." },
  { name: "schifta_task_create", text: "Aufgaben anlegen: Titel, Objekt, Termin — zugewiesen ans Team." },
  { name: "schifta_chat_send", text: "Nachrichten senden: Ansagen ans Team über den Schifta-Chat." },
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

const reels = [
  {
    src: "/media/reels/reel-verbinden.mp4",
    poster: "/media/reels/reel-verbinden.jpg",
    title: "Verbinden in 30 Sekunden",
    text: "Token erstellen, kopieren, in der KI einfügen — verbunden.",
  },
  {
    src: "/media/reels/reel-werkzeug.mp4",
    poster: "/media/reels/reel-werkzeug.jpg",
    title: "Erstes Werkzeug nutzen",
    text: "Ein Satz an deine KI — der Einsatz steht in Schifta.",
  },
];

export default function KonnektorenPage() {
  return (
    <div className={siteScopeClass}>
      <main className="mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-10">
        <SiteHeader />
        <PageHero
          title="Deine KI. Deine Firma. Verbunden."
          text="Schifta spricht MCP — den offenen Standard, mit dem Claude, ChatGPT und Muse sicher mit deinen Firmendaten arbeiten. Du verbindest einmal, danach steuerst du Schifta aus deiner KI."
        />

        <ul className="site-keep mt-10 flex flex-wrap items-center gap-x-10 gap-y-6">
          {(["claude", "openai", "meta", "cursor"] as const).map((id) => (
            <li key={id} className="flex items-center gap-3 text-ink">
              <BrandLogo id={id} size={36} label={BRAND_NAME[id]} />
              <span className="text-[19px] font-bold">{BRAND_NAME[id]}</span>
            </li>
          ))}
        </ul>

        {/* Einrichtung in 3 Schritten */}
        <section className="mt-14 sm:mt-20">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Einrichten in drei Schritten.</h2>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((s) => (
              <article key={s.nr} className="rounded-card bg-fill p-7">
                <p className="text-[15px] font-bold tabular-nums text-primary">{s.nr}</p>
                <h3 className="mt-3 text-section font-bold tracking-tight">{s.title}</h3>
                <p className="mt-2 text-[15px] leading-[1.55] text-soft">{s.text}</p>
              </article>
            ))}
          </div>

          {/* Fertige Konfiguration zum Kopieren */}
          <div className="mt-6 overflow-hidden rounded-card bg-inkfix text-paperfix">
            <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-5">
              <h3 className="text-section font-bold tracking-tight">Deine MCP-Konfiguration</h3>
              <span className="rounded-full bg-paper/10 px-3 py-1 text-[14px] font-bold">Server: {MCP_URL}</span>
            </div>
            <pre className="overflow-x-auto px-6 pb-6 pt-4 font-mono text-[13px] leading-[1.6] text-paperfix/85">
              {configSnippet}
            </pre>
            <p className="border-t border-white/10 px-6 py-4 text-[15px] font-semibold text-paperfix/70">
              Token durch deinen eigenen ersetzen — er steht nur einmal in den Einstellungen.
              Funktioniert mit jedem MCP-fähigen Client (Claude, Muse, ChatGPT u. a.).
            </p>
          </div>
        </section>

        {/* Reels */}
        <section className="mt-16 sm:mt-24">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Ansehen statt lesen: die Einrichtung im Video.</h2>
          <div className="mt-10 grid gap-6 sm:grid-cols-2">
            {reels.map((r) => (
              <figure key={r.src} className="mx-auto w-full max-w-[320px]">
                <div className="overflow-hidden rounded-[36px] bg-inkfix p-[8px] shadow-xl">
                  <video
                    className="aspect-[9/16] w-full rounded-[28px] bg-black object-cover"
                    controls
                    playsInline
                    preload="none"
                    poster={r.poster}
                    src={r.src}
                    aria-label={`Video: ${r.title}`}
                  />
                </div>
                <figcaption className="mt-3 text-center">
                  <span className="block text-[15.5px] font-bold tracking-tight">{r.title}</span>
                  <span className="mt-0.5 block text-[15px] font-semibold text-soft">{r.text}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        {/* Werkzeuge */}
        <section className="mt-16 sm:mt-24">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">Acht Werkzeuge für deine KI.</h2>
          <p className="mt-3 max-w-2xl text-[16px] leading-[1.55] text-soft">
            Kein Vollzugriff, keine Hintertür: Deine KI bekommt genau diese Werkzeuge — jede
            Aktion mit deinen Rechten, im Audit-Log und in der Protokoll-Kette festgehalten.
          </p>
          <div className="mt-10 grid gap-4 sm:grid-cols-2">
            {tools.map((t) => (
              <article key={t.name} className="rounded-card bg-fill p-6">
                <h3 className="font-mono text-[14.5px] font-bold tracking-tight text-primary">{t.name}</h3>
                <p className="mt-1.5 text-[15px] leading-[1.55] text-soft">{t.text}</p>
              </article>
            ))}
          </div>
        </section>

        {/* BYOK + Sicherheit */}
        <section className="mt-16 grid gap-4 sm:mt-24 md:grid-cols-2">
          <article className="rounded-card bg-primary-faint p-8">
            <h2 className="text-section font-bold tracking-tight">Eigener KI-Schlüssel (BYOK)</h2>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Für den eingebauten Assistenten kannst du in den Einstellungen deinen eigenen
              Anthropic-Schlüssel hinterlegen — dann läuft die App-KI über dein Konto. Der
              Schlüssel wird serverseitig verwahrt und nie im Klartext angezeigt.
            </p>
          </article>
          <article className="rounded-card bg-fill p-8">
            <h2 className="text-section font-bold tracking-tight">Sicher per Design</h2>
            <p className="mt-2 text-[15px] leading-[1.55] text-soft">
              Token = deine Rechte, nicht mehr. Widerruf mit einem Tipp in den Einstellungen —
              ab dann ist die Verbindung tot. Jede Werkzeug-Aktion wird protokolliert
              (fälschungssicher verkettet).
            </p>
            <Link href="/sicherheit" className="mt-4 inline-block text-[15px] font-semibold text-primary">
              Mehr zur Sicherheit →
            </Link>
          </article>
        </section>

        <CtaBand
          title="Einmal verbinden. Ab dann per Satz steuern."
          text="Kostenlos starten, Token erstellen, KI verbinden — in wenigen Minuten erledigt."
        />
        <SiteFooter />
      </main>
      <SiteChat />
    </div>
  );
}
