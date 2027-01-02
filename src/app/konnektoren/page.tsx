import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { appBaseUrl } from "@/lib/appurl";
import { Kopf, Mehr, Seite, Teil } from "@/components/neu/Seite";
import Verbindung from "@/components/neu/Verbindung";
import KiEinrichten from "@/components/neu/KiEinrichten";
import KiKann, { KiRegeln, type Werkzeug } from "@/components/neu/KiKann";
import SeitenLd from "@/components/site/SeitenLd";

const SITE_URL = appBaseUrl();
const MCP_URL = `${SITE_URL}/api/mcp`;

export const metadata: Metadata = {
  title: `Konnektoren & MCP — deine KI mit Stundello verbinden — ${BRAND.name}`,
  description:
    "Verbinde Claude oder ChatGPT mit Stundello: Adresse eintragen, bei Stundello anmelden, erlauben. Deine Rechte, jederzeit trennbar.",
  alternates: { canonical: "/konnektoren" },
  openGraph: {
    type: "website",
    url: "/konnektoren",
    locale: "de_DE",
    siteName: BRAND.name,
    title: `Konnektoren & MCP — ${BRAND.name}`,
    description: "Deine eigene KI steuert Stundello — per MCP, mit deinen Rechten, jederzeit widerrufbar.",
    images: [{ url: "/og-stundello.png?v=6", width: 1200, height: 630, alt: BRAND.name }],
  },
};

const WERKZEUGE: Werkzeug[] = [
  { art: "schreiben", h: "Einsätze anlegen", p: "Person, Objekt, Datum und Zeit, direkt im Plan.", satz: "Lena morgen von 8 bis 12 in die Praxis.", name: "stundello_schedule_create" },
  { art: "lesen", h: "Plan lesen", p: "Wer arbeitet wann und wo.", satz: "Wer ist am Freitag im Büro am Stadtpark?", name: "stundello_schedule_list" },
  { art: "schreiben", h: "Aufgaben anlegen", p: "Titel, Objekt und Termin, für eine Person im Team.", satz: "Kerstin soll bis Freitag die Glastür putzen.", name: "stundello_task_create" },
  { art: "lesen", h: "Zeiten lesen", p: "Arbeitszeiten je Person und Monat.", satz: "Wie viele Stunden hat Marco im Dezember?", name: "stundello_times_list" },
  { art: "schreiben", h: "Nachrichten senden", p: "An eine Person aus dem Team, im Stundello-Chat.", satz: "Schreib Anna, dass der Schlüssel im Büro liegt.", name: "stundello_chat_send" },
  { art: "lesen", h: "Aufgaben lesen", p: "Was ist offen, was ist erledigt.", satz: "Was ist in der Kita noch offen?", name: "stundello_tasks_list" },
  { art: "schreiben", h: "Berichte erstellen", p: "Kunden-Bericht als PDF aus den Schichten eines Monats.", satz: "Mach den Dezember-Bericht für das Büro fertig.", name: "stundello_report_create" },
  { art: "lesen", h: "Team ansehen", p: "Wer gehört zur Firma, mit Name, Rolle und E-Mail.", satz: "Wer gehört alles zum Team?", name: "stundello_team_list" },
];

const configSnippet = `{
  "mcpServers": {
    "stundello": {
      "url": "${MCP_URL}",
      "headers": {
        "Authorization": "Bearer DEIN-TOKEN"
      }
    }
  }
}`;

/** Konnektoren (neu am 02.01.2027; Stefan: „schneller, mehr Aufwand, gesamte Seite, Logos klicken"): eine schnelle Szene mit vier KIs zum Anklicken, Einrichten je KI, die acht wichtigsten Werkzeuge (lib/mcp/tools.ts) mit dem Satz dazu, die Regeln zum Ausprobieren. */
export default function KonnektorenPage() {
  return (
    <Seite>
      <SeitenLd pfad="/konnektoren" name="Konnektoren" />
      <Kopf h1="Deine KI. Deine Firma." grau="Verbunden." satz="Stundello spricht MCP, den offenen Standard, mit dem Claude, ChatGPT, Gemini und Muse sicher mit deinen Firmendaten arbeiten. Du verbindest einmal, danach steuerst du Stundello aus deiner KI." tasten={[["/register?von=konnektoren", "Kostenlos starten"], ["/ki", "Mehr zu Nello"]]}><Verbindung /></Kopf>
      <Teil h="Einrichten" hell="in drei Schritten." grau>
        <KiEinrichten url={MCP_URL} code={configSnippet} />
      </Teil>
      <Teil h="Das kann deine KI" hell="in Stundello." p="Du sagst einen Satz, deine KI erledigt es mit festen Werkzeugen. Hier die wichtigsten. Lesen geht in jedem Tarif, planen und schreiben ab Plus.">
        <KiKann werkzeuge={WERKZEUGE} />
      </Teil>
      <Teil h="Deine Regeln." hell="Deine Schlüssel." grau>
        <KiRegeln />
        <Mehr links={[["/sicherheit", "Sicherheit und Garantie"], ["/ki", "Nello"], ["/daten", "Wo deine Daten liegen"]]} />
      </Teil>
    </Seite>
  );
}
