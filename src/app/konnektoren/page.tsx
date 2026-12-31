import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { appBaseUrl } from "@/lib/appurl";
import { Karten, Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import Verbindung from "@/components/neu/Verbindung";
import Adresse from "@/components/neu/Adresse";
import SeitenLd from "@/components/site/SeitenLd";

const SITE_URL = appBaseUrl();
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
    images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }],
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
  { name: "stundello_team_list", text: "Team ansehen: Wer gehört zur Firma — Namen, Rollen, Kontakte." },
  { name: "stundello_schedule_list", text: "Einsätze lesen: Wer arbeitet wann und wo." },
  { name: "stundello_schedule_create", text: "Einsätze anlegen: Person, Objekt, Datum und Zeit — direkt im Plan." },
  { name: "stundello_tasks_list", text: "Aufgaben lesen: Was ist offen, was ist erledigt." },
  { name: "stundello_task_create", text: "Aufgaben anlegen: Titel, Objekt, Termin — zugewiesen ans Team." },
  { name: "stundello_chat_send", text: "Nachrichten senden: Ansagen ans Team über den Stundello-Chat." },
  { name: "stundello_times_list", text: "Zeiten lesen: Erfasste Arbeitszeiten je Person und Zeitraum." },
  { name: "stundello_report_create", text: "Berichte erstellen: Kunden-Bericht aus dem Protokoll erzeugen." },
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

/** Konnektoren im neuen Stil (Stefan, 31.12.2026): eine Szene mit der eigenen KI, drei Schritte samt Adresse zum Kopieren, die acht Werkzeuge, die Regeln. */
export default function KonnektorenPage() {
  return (
    <Seite>
      <SeitenLd pfad="/konnektoren" name="Konnektoren" />
      <Kopf h1="Deine KI. Deine Firma." grau="Verbunden." satz="Stundello spricht MCP, den offenen Standard, mit dem Claude, ChatGPT, Gemini und Muse sicher mit deinen Firmendaten arbeiten. Du verbindest einmal, danach steuerst du Stundello aus deiner KI." tasten={[["/register?von=konnektoren", "Kostenlos starten"], ["/ki", "Mehr zu Nello"]]}><Verbindung /></Kopf>
      <Teil h="Einrichten" hell="in drei Schritten." grau>
        <Karten karten={steps.map((x, i) => ({ z: ["dokumente", "zauber", "freigabe"][i], h: x.title, p: x.text }))} />
        <Adresse url={MCP_URL} code={configSnippet} />
      </Teil>
      <Teil h="Acht Werkzeuge" hell="für deine KI." p="Kein Vollzugriff, keine Hintertür: Deine KI bekommt genau diese Werkzeuge. Jede Aktion läuft mit deinen Rechten und steht im Protokoll.">
        <div className={s.werkzeuge}>
          {tools.map((x) => { const [kurz, ...rest] = x.text.split(": "); return <article key={x.name}><h3>{kurz}</h3><p>{rest.join(": ")}</p><code>{x.name}</code></article>; })}
        </div>
      </Teil>
      <Teil h="Deine Regeln." hell="Deine Schlüssel." grau>
        <Karten spalten={2} karten={[
          { z: "schluessel", h: "Eigener KI-Schlüssel (BYOK)", p: "Für den eingebauten Assistenten kannst du in den Einstellungen deinen eigenen Anthropic-Schlüssel hinterlegen. Dann läuft die App-KI über dein Konto. Der Schlüssel wird serverseitig verwahrt und nie im Klartext angezeigt." },
          { z: "kontrolle", h: "Sicher per Design", p: "Deine KI darf, was du darfst, nicht mehr. Widerruf mit einem Klick in den Einstellungen, ab dann ist die Verbindung getrennt. Jede Werkzeug-Aktion wird protokolliert und ist fälschungssicher verkettet." },
        ]} />
        <Mehr links={[["/sicherheit", "Sicherheit und Garantie"], ["/ki", "Nello"], ["/daten", "Wo deine Daten liegen"]]} />
      </Teil>
    </Seite>
  );
}
