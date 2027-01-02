import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { SITE_URL } from "@/lib/siteurl";
import { Kopf, Mehr, Seite, Teil, seite as s } from "@/components/neu/Seite";
import { GARANTIE_PARAGRAPHEN } from "@/components/Garantie";
import Kette, { type KetteText } from "@/components/neu/Kette";
import Mosaik, { type Stein } from "@/components/neu/Motive";
import { DatenKlein, Urkunde, type DatenText } from "@/components/neu/Sicher";
import { getServerT } from "@/lib/i18n/server";

type Paar = [h: string, p: string];
type Text = {
  titel: string; meta: string; og: string; h1: string; grau: string; satz: string; start: string; wo: string;
  kette: KetteText; glieder: Paar[]; garantie: Paar; urkunde: string; schutz: Paar; punkte: Paar[]; daten: DatenText; mehr: [string, string, string];
};
/** Alle Sätze der Seite, je Sprache. Jede Aussage ist am 31.12.2026 gegen die App geprüft (Protokoll, Standort, Rollen, Exporte): nichts ergänzen, was dort nicht stimmt. */
const TEXT: Record<string, Text> = {
  de: {
    titel: "Sicherheit & Prüfsicherheit", meta: "Das Stundello-Arbeitsprotokoll ist fälschungssicher: Prüfkette, Prüfnummer auf Berichten als PDF, jede spätere Korrektur bleibt sichtbar. Dazu Zugriff nach Rollen.", og: "Jede spätere Korrektur bleibt sichtbar. So schützt Stundello deinen Nachweis.",
    h1: "Nachweis, der hält.", grau: "Auch später noch.", satz: "Ein Stundenzettel lässt sich nachträglich ändern, das Stundello-Protokoll nicht unbemerkt. Jeder Eintrag ist in eine Prüfkette eingehängt, die jede Veränderung verrät.", start: "Kostenlos starten", wo: "Wo deine Daten liegen",
    kette: { ganz: "Lückenlos.", bruch: "Gerissen.", eintraege: ["Schicht gestartet", "Rundgang fertig", "Schicht beendet", "Unterschrieben", "Freigegeben"], davor: "davor", summe: "Prüfsumme", aendern: "Uhrzeit ändern", ok: "Lückenlos geprüft.", tipp: "Tipp auf einen Eintrag und ändere seine Uhrzeit.", bei: "Kette gerissen bei", zurueck: "Zurücksetzen" },
    glieder: [["Jeder Eintrag zählt", "Start, Ende, Rundgang, Freigabe, Korrektur: Jeder Eintrag im Protokoll bekommt eine eigene Prüfsumme."], ["Die Kette schließt sich", "Jede Prüfsumme enthält die des vorherigen Eintrags. Wer einen Eintrag verändert, bricht alle folgenden."], ["Der Bruch wird sichtbar", "Die App prüft die Kette und zeigt „Lückenlos geprüft“ oder „Hier stimmt etwas nicht“."]],
    garantie: ["Unsere Garantie.", "Jede spätere Korrektur bleibt sichtbar."], urkunde: "Dein Arbeitsprotokoll ist fälschungssicher.",
    schutz: ["Geschützt,", "wo es im Alltag zählt."],
    punkte: [["Änderungs-Historie offen", "Wer wann eine Zeit freigibt oder korrigiert, steht im Protokoll. Die Leitung kann es einsehen, aber nicht löschen."], ["Standort nur in einzelnen Momenten", "Bei Start, Pause und Ende, bei Fotos und Notizen und im Rundgang. Keine Ortung im Hintergrund. Live-Standort nur freiwillig und nur, solange die Schicht läuft."], ["Zugriff nach Rollen", "Die Leitung sieht ihre Firma. Kräfte sehen ihre Zeiten, ihren Plan und den Team-Chat. Auftraggeber sehen ihre Objekte, deren Kontrollen und die Berichte, die du ihnen schickst."]],
    daten: { ort: "Frankfurt am Main.", hier: "Hier liegen deine Daten und Dateien.", fakten: [["Keine Werbung.", "Wir verkaufen deine Daten nicht und nutzen sie nicht für Werbung."], ["Die KI fragt vorher.", "Ohne deine Erlaubnis geht nichts an ein Sprachmodell."], ["Du nimmst alles mit.", "Zeiten als PDF oder CSV. Die Löschung stößt du in den Einstellungen selbst an."]], alle: "Alle Dienstleister ansehen" },
    mehr: ["Datenschutz im Detail", "Wunsch-Garantie", "Alle Funktionen"],
  },
  en: {
    titel: "Security & verifiable records", meta: "The Stundello work log is tamper-proof: a check chain, a check number on PDF reports, and every later correction stays visible. Plus access by role.", og: "Every later correction stays visible. That is how Stundello protects your records.",
    h1: "Proof that holds.", grau: "Later on, too.", satz: "A timesheet can be changed afterwards. The Stundello log cannot, at least not unnoticed. Every entry is part of a check chain that gives away any change.", start: "Start for free", wo: "Where your data is stored",
    kette: { ganz: "Unbroken.", bruch: "Broken.", eintraege: ["Shift started", "Round done", "Shift ended", "Signed", "Approved"], davor: "before", summe: "Checksum", aendern: "change time", ok: "Checked, no gaps.", tipp: "Tap an entry and change its time.", bei: "Chain broken at", zurueck: "Reset" },
    glieder: [["Every entry counts", "Start, end, round, approval, correction: every entry in the log gets its own checksum."], ["The chain closes", "Each checksum contains the one before it. Change one entry and you break all that follow."], ["The break becomes visible", "The app checks the chain and shows “Checked, no gaps” or “Something is wrong here”."]],
    garantie: ["Our guarantee.", "Every later correction stays visible."], urkunde: "Your work log is tamper-proof.",
    schutz: ["Protected", "where it matters every day."],
    punkte: [["Open change history", "Who approves or corrects a time, and when, is in the log. Managers can view it but not delete it."], ["Location only at single moments", "At start, break and end, with photos and notes, and on rounds. No tracking in the background. Live location is voluntary and only while the shift is running."], ["Access by role", "Managers see their company. Cleaners see their hours, their schedule and the team chat. Clients see their sites, the inspections there and the reports you send them."]],
    daten: { ort: "Frankfurt am Main.", hier: "This is where your data and files are stored.", fakten: [["No advertising.", "We do not sell your data or use it for advertising."], ["The AI asks first.", "Without your permission nothing goes to a language model."], ["You take everything with you.", "Hours as PDF or CSV. You start the deletion yourself in the settings."]], alle: "See all service providers" },
    mehr: ["Privacy in detail", "Wish guarantee", "All features"],
  },
  pl: {
    titel: "Bezpieczeństwo i wiarygodny protokół", meta: "Protokół pracy Stundello jest odporny na fałszerstwa: łańcuch kontrolny, numer kontrolny na raportach PDF, każda późniejsza korekta pozostaje widoczna. Do tego dostęp według ról.", og: "Każda późniejsza korekta pozostaje widoczna. Tak Stundello chroni twój dowód.",
    h1: "Dowód, który się broni.", grau: "Także później.", satz: "Kartę czasu można później zmienić, a protokołu Stundello nie da się zmienić niezauważenie. Każdy wpis jest częścią łańcucha kontrolnego, który zdradza każdą zmianę.", start: "Zacznij za darmo", wo: "Gdzie są twoje dane",
    kette: { ganz: "Bez luk.", bruch: "Zerwany.", eintraege: ["Zmiana rozpoczęta", "Obchód gotowy", "Zmiana zakończona", "Podpisano", "Zatwierdzono"], davor: "przed", summe: "Suma", aendern: "zmień godzinę", ok: "Sprawdzone, bez luk.", tipp: "Dotknij wpisu i zmień jego godzinę.", bei: "Łańcuch zerwany przy", zurueck: "Cofnij" },
    glieder: [["Liczy się każdy wpis", "Start, koniec, obchód, zatwierdzenie, korekta: każdy wpis w protokole dostaje własną sumę kontrolną."], ["Łańcuch się zamyka", "Każda suma kontrolna zawiera sumę poprzedniego wpisu. Kto zmieni jeden wpis, zrywa wszystkie następne."], ["Zerwanie widać od razu", "Aplikacja sprawdza łańcuch i pokazuje „Sprawdzone, bez luk” albo „Coś się tu nie zgadza”."]],
    garantie: ["Nasza gwarancja.", "Każda późniejsza korekta pozostaje widoczna."], urkunde: "Twój protokół pracy jest odporny na fałszerstwa.",
    schutz: ["Ochrona tam,", "gdzie liczy się na co dzień."],
    punkte: [["Otwarta historia zmian", "Kto i kiedy zatwierdza lub koryguje czas, jest w protokole. Kierownictwo może go zobaczyć, ale nie usunąć."], ["Lokalizacja tylko w pojedynczych momentach", "Przy starcie, przerwie i końcu, przy zdjęciach i notatkach oraz podczas obchodu. Bez śledzenia w tle. Lokalizacja na żywo tylko dobrowolnie i tylko w czasie zmiany."], ["Dostęp według ról", "Kierownictwo widzi swoją firmę. Pracownicy widzą swój czas, swój grafik i czat zespołu. Zleceniodawcy widzą swoje obiekty, ich kontrole i raporty, które im wysyłasz."]],
    daten: { ort: "Frankfurt nad Menem.", hier: "Tu są twoje dane i pliki.", fakten: [["Bez reklam.", "Nie sprzedajemy twoich danych i nie używamy ich do reklam."], ["AI najpierw pyta.", "Bez twojej zgody nic nie trafia do modelu językowego."], ["Zabierasz wszystko ze sobą.", "Czas pracy jako PDF lub CSV. Usunięcie uruchamiasz samodzielnie w ustawieniach."]], alle: "Zobacz wszystkich usługodawców" },
    mehr: ["Ochrona danych w szczegółach", "Gwarancja życzeń", "Wszystkie funkcje"],
  },
  ru: {
    titel: "Безопасность и надёжный журнал", meta: "Рабочий журнал Stundello защищён от подделки: контрольная цепочка, проверочный номер на отчётах в PDF, каждое позднее исправление остаётся видимым. И доступ по ролям.", og: "Каждое позднее исправление остаётся видимым. Так Stundello защищает твоё подтверждение.",
    h1: "Надёжное подтверждение.", grau: "И спустя время.", satz: "Табель можно изменить задним числом, а журнал Stundello незаметно изменить нельзя. Каждая запись входит в контрольную цепочку, которая выдаёт любое изменение.", start: "Начать бесплатно", wo: "Где лежат твои данные",
    kette: { ganz: "Всё цело.", bruch: "Разрыв.", eintraege: ["Смена начата", "Обход готов", "Смена окончена", "Подписано", "Подтверждено"], davor: "до", summe: "Сумма", aendern: "изменить время", ok: "Проверено, без пробелов.", tipp: "Нажми на запись и измени её время.", bei: "Цепочка разорвана:", zurueck: "Сбросить" },
    glieder: [["Важна каждая запись", "Начало, конец, обход, подтверждение, исправление: каждая запись в журнале получает свою контрольную сумму."], ["Цепочка замыкается", "Каждая контрольная сумма содержит сумму предыдущей записи. Изменишь одну запись — сломаешь все следующие."], ["Разрыв сразу виден", "Приложение проверяет цепочку и показывает «Проверено, без пробелов» или «Здесь что-то не так»."]],
    garantie: ["Наша гарантия.", "Каждое позднее исправление остаётся видимым."], urkunde: "Твой рабочий журнал защищён от подделки.",
    schutz: ["Защита там,", "где она важна каждый день."],
    punkte: [["Открытая история изменений", "Кто и когда подтвердил или исправил время, записано в журнале. Руководство может его посмотреть, но не удалить."], ["Геолокация только в отдельные моменты", "При начале, перерыве и конце, при фото и заметках и во время обхода. Без отслеживания в фоне. Живая геолокация только добровольно и только пока идёт смена."], ["Доступ по ролям", "Руководство видит свою компанию. Сотрудники видят своё время, свой план и чат команды. Заказчики видят свои объекты, их проверки и отчёты, которые ты им отправляешь."]],
    daten: { ort: "Франкфурт.", hier: "Здесь лежат твои данные и файлы.", fakten: [["Без рекламы.", "Мы не продаём твои данные и не используем их для рекламы."], ["ИИ сначала спрашивает.", "Без твоего разрешения ничего не уходит в языковую модель."], ["Ты всё забираешь с собой.", "Рабочее время в PDF или CSV. Удаление запускаешь в настройках."]], alle: "Все поставщики услуг" },
    mehr: ["Защита данных подробно", "Гарантия пожеланий", "Все функции"],
  },
};

export async function generateMetadata(): Promise<Metadata> {
  const { lang, locale } = await getServerT(), x = TEXT[lang] ?? TEXT.de, title = `${x.titel} — ${BRAND.name}`;
  return {
    title,
    description: x.meta,
    alternates: { canonical: "/sicherheit" },
    openGraph: { type: "website", url: "/sicherheit", locale: locale.replace("-", "_"), siteName: BRAND.name, title, description: x.og, images: [{ url: "/og-stundello.png?v=7", width: 1200, height: 630, alt: BRAND.name }] },
  };
}

/** Szene zu den Schutzmaßnahmen, in der Reihenfolge von `punkte`. */
const SZENEN: Stein["m"][] = ["historie", "standort", "rollen"];

/** Sicherheit im neuen Stil (Stefan, 31.12.2026): die Prüfkette zum Ausprobieren, die Garantie als Urkunde, die Schutzmaßnahmen als Mosaik, klein dazu, wo die Daten liegen (die ganze Liste steht auf /daten). */
export default async function SicherheitPage() {
  const { lang } = await getServerT(), x = TEXT[lang] ?? TEXT.de;
  const jsonLd = { "@context": "https://schema.org", "@type": "WebPage", "@id": `${SITE_URL}/sicherheit`, name: `${x.titel} — ${BRAND.name}`, url: `${SITE_URL}/sicherheit`, inLanguage: lang, isPartOf: { "@id": `${SITE_URL}/#website` }, about: { "@id": `${SITE_URL}/#app` } };
  return (
    <Seite krume={["/sicherheit", "Sicherheit"]} ld={jsonLd}>
      <Kopf h1={x.h1} grau={x.grau} satz={x.satz} tasten={[["/register?von=sicherheit", x.start], ["#daten", x.wo]]}>
        <Kette x={x.kette} />
        <div className={s.spalten}>{x.glieder.map(([h, p]) => <p key={h}><b>{h}</b>{p}</p>)}</div>
      </Kopf>
      <Teil h={x.garantie[0]} hell={x.garantie[1]} grau><Urkunde h={x.urkunde} klauseln={GARANTIE_PARAGRAPHEN[lang] ?? GARANTIE_PARAGRAPHEN.de} /></Teil>
      <Teil h={x.schutz[0]} hell={x.schutz[1]}><Mosaik steine={x.punkte.map(([h, p], i) => ({ m: SZENEN[i], h, p }))} /></Teil>
      <Teil h={`${x.wo}.`} grau><DatenKlein x={x.daten} /><Mehr links={[["/datenschutz", x.mehr[0]], ["/garantie", x.mehr[1]], ["/funktionen", x.mehr[2]]]} /></Teil>
    </Seite>
  );
}
