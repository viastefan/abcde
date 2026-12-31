import type { Metadata } from "next";
import { BRAND } from "@/lib/brand";
import { getServerLang } from "@/lib/i18n/server";
import type { Lang } from "@/lib/i18n/core";
import FragenListe from "@/components/neu/FragenListe";
import { Kopf, Seite } from "@/components/neu/Seite";
import { GARANTIE_EUR, STAFFEL_AB, einstieg, euro, monatspreis, proKopf } from "@/lib/tarif";
import { SITE_URL } from "@/lib/siteurl";

/** Alle Texte der Seite je Sprache. Sie stehen hier und nicht in lib/i18n, damit der Browser nur die Fragen der eigenen Sprache lädt. */
type Text = { titel: string; meta: string; og: string; h1: string; grau: string; satz: string; taste: string; gruppen: [thema: string, fragen: [frage: string, antwort: string][]][] };
const plus = euro(proKopf("team") ?? 0), ultra = euro(proKopf("ultra") ?? 0), plusMin = euro(einstieg("team")), ultraMin = euro(einstieg("ultra"));
/** Tausender auf Englisch mit Komma, auf Polnisch und Russisch mit Abstand; sonst liest sich „1.035 €“ dort wie ein Euro. */
const plus15 = euro(monatspreis("team", 15)), ultra15 = euro(monatspreis("ultra", 15)), garantie = euro(GARANTIE_EUR);

const TEXTE: Record<Lang, Text> = {
  de: {
    titel: "Fragen & Antworten",
    meta: "Echte Fragen zu Stundello, kurz beantwortet: Installation, Preise, KI, Prüfsicherheit, Lohnbüro, Wechsel von einem anderen Tool, Standort und Offline-Betrieb.",
    og: "Alles Wichtige zu Stundello, kurz beantwortet.",
    h1: "Fragen,", grau: "kurz beantwortet.",
    satz: "Echte Fragen aus dem Produkt: Installation, Kosten, Prüfsicherheit, Lohnbüro und der Wechsel von einem anderen Tool. Deine fehlt? Stefan und Ramon antworten persönlich.",
    taste: "Schreib uns",
    gruppen: [
      ["Start & Installation", [
        ["Was ist Stundello?", "Stundello ist Schichtplanung für Reinigungsfirmen und alle, die an wechselnden Einsatzorten arbeiten: Einsätze planen, Schicht am Objekt starten, Zeit und Pausen werden festgehalten. Dazu kommen Kalender, Aufgaben, Rundgang-Dokumentation mit Foto und Bericht, Verträge und Rechnungen. Stundello läuft direkt im Browser, auf Handy, Tablet und Computer."],
        ["Wie installiere ich die App?", "Du öffnest Stundello im Browser und legst es auf den Startbildschirm. Dann startet es wie eine eigene App, auch am Computer. Die Apps für App Store und Google Play kommen bald."],
        ["Für wen ist Stundello?", "Für alle, die unterwegs oder an wechselnden Einsatzorten arbeiten, zum Beispiel in Reinigung, Handwerk, Pflege, Bau und Gastronomie. Am tiefsten ausgebaut ist Stundello für die Reinigung: mit Putzplänen je Objekt, Rundgängen mit Foto und Kontrollen, die auch Auftraggeber einsehen können."],
        ["Funktioniert Stundello auch ohne Internet?", "Ja. Start, Pause und Ende werden ohne Netz auf deinem Gerät gespeichert und automatisch übertragen, sobald du wieder Netz hast. Eine ohne Netz gestartete Schicht ist als „offline erfasst“ markiert."],
      ]],
      ["Kosten", [
        ["Was kostet Stundello?", `Der Start ist kostenlos. Plus kostet ${plus} je Mitarbeiter im Monat, Ultra ${ultra}, mindestens aber ${plusMin} und ${ultraMin} je Firma. Ab dem ${STAFFEL_AB}. Mitarbeiter wird jeder weitere günstiger. Die Einrichtung kostet nichts. Bei 15 Mitarbeitern sind das ${plus15} oder ${ultra15} im Monat. Zahlst du jährlich, sind zwei Monate gratis. Alle Preise netto.`],
        ["Was ist die Wunsch-Garantie?", `Ein freiwilliges Extra zu Plus und Ultra für ${garantie} netto, einmalig. Zwölf Monate lang bauen wir deine Wünsche in Stundello ein, wenn sie in den Rahmen passen. Der Rahmen steht offen auf der Seite Wunsch-Garantie. Sie endet von selbst.`],
        ["Wer zählt als Mitarbeiter?", "Jeder Mitarbeiter mit Zugang. Inhaber, Disposition und eingeladene Kunden zählen nicht mit. Stundello zählt selbst, du musst nichts melden."],
        ["Kostet die KI extra?", "Nein. Fragen beantwortet Nello in jedem Tarif. Ab Plus plant Nello mit: Du schreibst einen Satz, Nello legt dir Einsatz, Aufgabe oder Nachricht zur Bestätigung vor und schlägt bei Ausfall Ersatz vor. In Ultra teilt Nello auf Wunsch selbst ein."],
        ["Muss ich erst eine Demo buchen?", "Nein. Du registrierst dich, legst deine Firma an und planst den ersten Einsatz, ganz ohne Verkaufsgespräch. Wer erst nur schauen will, öffnet die Demo: Beispieldaten, kein Konto nötig."],
      ]],
      ["Nachweis & Sicherheit", [
        ["Was heißt „fälschungssicher“ konkret?", "Jeder Eintrag im Arbeitsprotokoll trägt eine Prüfsumme, die auch die des vorherigen Eintrags enthält, wie eine Kette. Wird ein Eintrag nachträglich verändert, bricht die Kette an dieser Stelle, und die App zeigt das an. Jede PDF trägt außerdem eine Prüfnummer, mit der du die Datei auf stundello.com/pruefen kontrollieren kannst."],
        ["Wird mein Standort dauerhaft überwacht?", "Nein. Der Standort wird nur in einzelnen Momenten erfasst: bei Start, Pause und Ende der Schicht, bei Fotos und Notizen und im Rundgang. Im Hintergrund wird nichts geortet. Einen Live-Standort gibt es nur, wenn du ihn selbst freigibst, und nur, solange deine Schicht läuft."],
        ["Kann mein Kunde mitsehen?", "Ja, wenn du ihn einlädst. Er sieht seine eigenen Objekte, deren Kontrollen und die Berichte, die du ihm schickst. In einem Kunden-Bericht stehen auch Namen und Einsatzzeiten an seinem Objekt."],
        ["Wer sieht meine Zeiten?", "Du und die Leitung deiner Firma. Schickt sie einem Kunden einen Bericht, stehen darin deine Einsatzzeiten an seinem Objekt."],
        ["Wo liegen meine Daten?", "Deine Daten und Dateien liegen in Frankfurt am Main. Welche Dienstleister beteiligt sind, auch aus den USA, steht auf der Seite „Wo deine Daten liegen“. In den Einstellungen siehst du, was über dich gespeichert ist, lädst es herunter oder löschst dein Konto."],
      ]],
      ["Alltag & Lohnbüro", [
        ["Wie werden Pausen gezählt?", "Mit „Pause“ hältst du die laufende Schicht an, mit „Weiter“ geht es weiter. Pausen werden von der Arbeitszeit abgezogen und im Bericht getrennt ausgewiesen."],
        ["Kann ich meine Zeiten exportieren?", "Ja. Deine Zeiten lädst du als PDF oder CSV herunter, mit Pausen und Fahrzeit. Im PDF stehen auch die Notizen aus der Schicht."],
        ["Ersetzt Stundello mein Lohnbüro?", "Nein. Stundello bereitet die Lohnabrechnung vor: Der Lohn-Export enthält die freigegebenen Zeiten mit Nacht-, Sonntags- und Feiertagszuschlägen für dein Lohnbüro. Er ist keine zertifizierte Abrechnung. Für den Steuerberater gibt es einen eigenen Export mit Zeiten und Ausgaben."],
      ]],
      ["Wechsel & KI", [
        ["Ich nutze schon ein anderes Tool. Wie wechsle ich?", "Mitarbeiter, Objekte und Pläne kommen mit: Du lädst Screenshots, PDF, Excel, CSV oder deinen Kalender hoch, prüfst die Liste und speicherst. Eine direkte Verbindung zu anderen Tools gibt es nicht. Im kostenlosen Wechsel-Check zeigen wir dir das in 20 Minuten mit deinen Daten."],
        ["Brauche ich eine eigene KI für Stundello?", "Nein. Nello ist eingebaut. Ab Plus tippst oder sprichst du, und Nello legt dir Einsätze, Aufgaben und Berichte zur Bestätigung vor. Wer schon eine eigene KI nutzt, zum Beispiel Claude, ChatGPT, Gemini oder Muse, kann sie zusätzlich mit den Firmendaten verbinden."],
      ]],
    ],
  },
  en: {
    titel: "Questions & answers",
    meta: "Real questions about Stundello, answered briefly: installation, prices, AI, audit-proof records, payroll, switching from another tool, location and offline use.",
    og: "Everything important about Stundello, answered briefly.",
    h1: "Questions,", grau: "answered briefly.",
    satz: "Real questions from the product: installation, costs, audit-proof records, payroll and switching from another tool. Yours is missing? Stefan and Ramon answer personally.",
    taste: "Write to us",
    gruppen: [
      ["Start & installation", [
        ["What is Stundello?", "Stundello is shift planning for cleaning companies and everyone who works at changing sites: plan jobs, start the shift on site, time and breaks are recorded. On top come calendar, tasks, walkthroughs with photo and report, contracts and invoices. Stundello runs right in the browser, on phone, tablet and computer."],
        ["How do I install the app?", "Open Stundello in the browser and add it to your home screen. It then starts like an app of its own, on the computer too. The apps for the App Store and Google Play are coming soon."],
        ["Who is Stundello for?", "For everyone who works on the move or at changing sites, for example in cleaning, trades, care, construction and hospitality. Stundello goes deepest for cleaning: with cleaning plans per site, walkthroughs with photos and inspections that clients can view too."],
        ["Does Stundello work without internet?", "Yes. Without a connection, start, break and end are saved on your device and sent automatically once you are back online. A shift started offline is marked as recorded offline."],
      ]],
      ["Costs", [
        ["What does Stundello cost?", `Getting started is free. Plus costs ${plus} per employee per month, Ultra ${ultra}, with a minimum of ${plusMin} and ${ultraMin} per company. From employee no. ${STAFFEL_AB}, every further one costs less. Setup is free. With 15 employees that is ${plus15.replace(".", ",")} or ${ultra15.replace(".", ",")} per month. Pay yearly and two months are free. All prices excl. VAT.`],
        ["What is the wish guarantee?", `An optional extra for Plus and Ultra at ${garantie} excl. VAT, paid once. For twelve months we build your wishes into Stundello if they fit the scope. The scope is laid out on the wish guarantee page. It ends by itself.`],
        ["Who counts as an employee?", "Every employee with access. Owners, dispatch and invited clients do not count. Stundello counts by itself, you report nothing."],
        ["Does the AI cost extra?", "No. Nello answers questions in every plan. From Plus, Nello plans with you: you write one sentence, Nello prepares the job, task or message for you to confirm and suggests a replacement when someone is out. In Ultra, Nello can assign shifts by itself if you want."],
        ["Do I have to book a demo first?", "No. You sign up, create your company and plan your first job, no sales call needed. If you just want to look around, open the demo: sample data, no account needed."],
      ]],
      ["Records & security", [
        ["What does “tamper-proof” mean in practice?", "Every entry in the work log carries a checksum that includes the one of the entry before it, like a chain. If an entry is changed later, the chain breaks at that point and the app shows it. Every PDF also carries a check number you can use to verify the file at stundello.com/pruefen."],
        ["Is my location tracked all the time?", "No. Your location is only recorded at single moments: at the start, break and end of the shift, with photos and notes, and during walkthroughs. Nothing is tracked in the background. A live location only exists if you share it yourself, and only while your shift is running."],
        ["Can my client look in?", "Yes, if you invite them. They see their own sites, the inspections there and the reports you send them. A client report also contains names and working times at their site."],
        ["Who sees my times?", "You and the management of your company. If they send a client a report, it contains your working times at that client's site."],
        ["Where is my data stored?", "Your data and files are stored in Frankfurt am Main, Germany. Which service providers are involved, including some from the USA, is listed on the page about where your data is stored. In the settings you see what is stored about you, download it or delete your account."],
      ]],
      ["Everyday work & payroll", [
        ["How are breaks counted?", "“Break” pauses the running shift, “Continue” resumes it. Breaks are deducted from working time and shown separately in the report."],
        ["Can I export my times?", "Yes. You download your times as PDF or CSV, with breaks and driving time. The PDF also contains the notes from the shift."],
        ["Does Stundello replace my payroll office?", "No. Stundello prepares payroll: the payroll export contains the approved times with night, Sunday and holiday supplements for your payroll office. It is not a certified payroll. For your tax adviser there is a separate export with times and expenses."],
      ]],
      ["Switching & AI", [
        ["I already use another tool. How do I switch?", "Employees, sites and schedules come along: you upload screenshots, PDF, Excel, CSV or your calendar, check the list and save. There is no direct connection to other tools. In the free switch check we show you this in 20 minutes with your own data."],
        ["Do I need my own AI for Stundello?", "No. Nello is built in. From Plus you type or speak, and Nello prepares jobs, tasks and reports for you to confirm. If you already use your own AI, for example Claude, ChatGPT, Gemini or Muse, you can connect it to your company data as well."],
      ]],
    ],
  },
  pl: {
    titel: "Pytania i odpowiedzi",
    meta: "Prawdziwe pytania o Stundello, krótkie odpowiedzi: instalacja, ceny, AI, pewność zapisów, biuro płac, zmiana z innego narzędzia, lokalizacja i praca offline.",
    og: "Wszystko, co ważne o Stundello, w krótkich odpowiedziach.",
    h1: "Pytania", grau: "i krótkie odpowiedzi.",
    satz: "Prawdziwe pytania o produkt: instalacja, koszty, pewność zapisów, biuro płac i zmiana z innego narzędzia. Brakuje Twojego? Stefan i Ramon odpowiedzą osobiście.",
    taste: "Napisz do nas",
    gruppen: [
      ["Start i instalacja", [
        ["Czym jest Stundello?", "Stundello to planowanie zmian dla firm sprzątających i wszystkich, którzy pracują w różnych miejscach: planujesz zlecenia, zaczynasz zmianę na obiekcie, a czas i przerwy są zapisywane. Do tego kalendarz, zadania, obchody ze zdjęciem i raportem, umowy i faktury. Stundello działa prosto w przeglądarce, na telefonie, tablecie i komputerze."],
        ["Jak zainstalować aplikację?", "Otwierasz Stundello w przeglądarce i dodajesz do ekranu głównego. Potem uruchamia się jak osobna aplikacja, także na komputerze. Aplikacje w App Store i Google Play pojawią się wkrótce."],
        ["Dla kogo jest Stundello?", "Dla wszystkich, którzy pracują w terenie lub w różnych miejscach, na przykład w sprzątaniu, rzemiośle, opiece, na budowie i w gastronomii. Najbardziej rozbudowane jest Stundello dla sprzątania: plany sprzątania dla każdego obiektu, obchody ze zdjęciami i kontrole, które może zobaczyć także klient."],
        ["Czy Stundello działa bez internetu?", "Tak. Bez sieci początek, przerwa i koniec zapisują się na Twoim urządzeniu i wysyłają automatycznie, gdy znów masz zasięg. Zmiana rozpoczęta bez sieci jest oznaczona jako zapisana offline."],
      ]],
      ["Koszty", [
        ["Ile kosztuje Stundello?", `Start jest bezpłatny. Plus kosztuje ${plus} za pracownika miesięcznie, Ultra ${ultra}, ale co najmniej ${plusMin} i ${ultraMin} za firmę. Od ${STAFFEL_AB}. pracownika każdy kolejny jest tańszy. Wdrożenie nic nie kosztuje. Przy 15 pracownikach to ${plus15.replace(".", "\u00a0")} lub ${ultra15.replace(".", "\u00a0")} miesięcznie. Płacąc rocznie, dostajesz dwa miesiące gratis. Wszystkie ceny netto.`],
        ["Czym jest gwarancja życzeń?", `To dobrowolny dodatek do Plus i Ultra za ${garantie} netto, płatny raz. Przez dwanaście miesięcy wbudowujemy Twoje życzenia w Stundello, jeśli mieszczą się w ramach. Ramy opisujemy otwarcie na stronie gwarancji życzeń. Gwarancja kończy się sama.`],
        ["Kto liczy się jako pracownik?", "Każdy pracownik z dostępem. Właściciel, dyspozycja i zaproszeni klienci się nie liczą. Stundello liczy samo, niczego nie zgłaszasz."],
        ["Czy AI kosztuje dodatkowo?", "Nie. Na pytania Nello odpowiada w każdym pakiecie. Od Plus Nello planuje z Tobą: piszesz jedno zdanie, a Nello przygotowuje zlecenie, zadanie lub wiadomość do potwierdzenia i proponuje zastępstwo, gdy kogoś brakuje. W Ultra Nello na życzenie sam przydziela zmiany."],
        ["Czy muszę najpierw zamówić demo?", "Nie. Rejestrujesz się, zakładasz firmę i planujesz pierwsze zlecenie, bez rozmowy handlowej. Chcesz tylko popatrzeć? Otwórz demo: przykładowe dane, konto niepotrzebne."],
      ]],
      ["Dowody i bezpieczeństwo", [
        ["Co dokładnie znaczy „odporne na fałszowanie”?", "Każdy wpis w protokole pracy ma sumę kontrolną, która zawiera też sumę poprzedniego wpisu, jak łańcuch. Jeśli ktoś później zmieni wpis, łańcuch pęka w tym miejscu, a aplikacja to pokazuje. Każdy PDF ma też numer kontrolny, którym sprawdzisz plik na stundello.com/pruefen."],
        ["Czy moja lokalizacja jest stale śledzona?", "Nie. Lokalizacja jest zapisywana tylko w pojedynczych momentach: na początku, w przerwie i na końcu zmiany, przy zdjęciach i notatkach oraz podczas obchodu. W tle nic nie jest śledzone. Lokalizacja na żywo działa tylko, gdy sam ją udostępnisz, i tylko dopóki trwa Twoja zmiana."],
        ["Czy mój klient może to widzieć?", "Tak, jeśli go zaprosisz. Widzi swoje obiekty, kontrole na nich i raporty, które mu wyślesz. W raporcie dla klienta są też imiona i nazwiska oraz godziny pracy na jego obiekcie."],
        ["Kto widzi moje godziny?", "Ty i kierownictwo Twojej firmy. Jeśli wyślą klientowi raport, są w nim Twoje godziny pracy na jego obiekcie."],
        ["Gdzie są moje dane?", "Twoje dane i pliki są we Frankfurcie nad Menem. Jacy usługodawcy biorą w tym udział, także z USA, opisujemy na stronie o tym, gdzie są Twoje dane. W ustawieniach widzisz, co o Tobie zapisano, pobierasz to lub usuwasz konto."],
      ]],
      ["Codzienna praca i biuro płac", [
        ["Jak liczone są przerwy?", "„Przerwa” zatrzymuje trwającą zmianę, „Dalej” ją wznawia. Przerwy są odejmowane od czasu pracy i pokazane osobno w raporcie."],
        ["Czy mogę wyeksportować swoje godziny?", "Tak. Swoje godziny pobierasz jako PDF lub CSV, z przerwami i czasem jazdy. W PDF są też notatki ze zmiany."],
        ["Czy Stundello zastępuje biuro płac?", "Nie. Stundello przygotowuje rozliczenie płac: eksport zawiera zatwierdzone godziny z dodatkami za noc, niedzielę i święta dla Twojego biura płac. Nie jest to certyfikowane rozliczenie. Dla doradcy podatkowego jest osobny eksport z godzinami i wydatkami."],
      ]],
      ["Zmiana i AI", [
        ["Używam już innego narzędzia. Jak się przenieść?", "Pracownicy, obiekty i plany przechodzą z Tobą: wgrywasz zrzuty ekranu, PDF, Excel, CSV lub swój kalendarz, sprawdzasz listę i zapisujesz. Bezpośredniego połączenia z innymi narzędziami nie ma. W bezpłatnym sprawdzeniu przed zmianą pokażemy Ci to w 20 minut na Twoich danych."],
        ["Czy potrzebuję własnej AI do Stundello?", "Nie. Nello jest wbudowany. Od Plus piszesz lub mówisz, a Nello przygotowuje zlecenia, zadania i raporty do potwierdzenia. Jeśli masz już własną AI, na przykład Claude, ChatGPT, Gemini lub Muse, możesz ją dodatkowo połączyć z danymi firmy."],
      ]],
    ],
  },
  ru: {
    titel: "Вопросы и ответы",
    meta: "Настоящие вопросы о Stundello и короткие ответы: установка, цены, ИИ, надёжность записей, бухгалтерия, переход с другого инструмента, местоположение и работа без сети.",
    og: "Всё важное о Stundello в коротких ответах.",
    h1: "Вопросы", grau: "и короткие ответы.",
    satz: "Настоящие вопросы о продукте: установка, стоимость, надёжность записей, бухгалтерия и переход с другого инструмента. Твоего нет? Стефан и Рамон ответят лично.",
    taste: "Напиши нам",
    gruppen: [
      ["Начало и установка", [
        ["Что такое Stundello?", "Stundello — это планирование смен для клининговых компаний и всех, кто работает на разных объектах: планируешь выезды, начинаешь смену на объекте, время и перерывы записываются. Ещё есть календарь, задачи, обходы с фото и отчётом, договоры и счета. Stundello работает прямо в браузере, на телефоне, планшете и компьютере."],
        ["Как установить приложение?", "Открой Stundello в браузере и добавь на главный экран. После этого Stundello запускается как отдельное приложение, в том числе на компьютере. Приложения для App Store и Google Play скоро появятся."],
        ["Для кого Stundello?", "Для всех, кто работает в разъездах или на разных объектах, например в клининге, ремёслах, уходе, строительстве и гастрономии. Лучше всего Stundello подходит для клининга: планы уборки для каждого объекта, обходы с фото и проверки, которые может видеть и заказчик."],
        ["Работает ли Stundello без интернета?", "Да. Без сети начало, перерыв и конец сохраняются на твоём устройстве и отправляются автоматически, как только сеть появится. Смена, начатая без сети, помечена как записанная офлайн."],
      ]],
      ["Стоимость", [
        ["Сколько стоит Stundello?", `Начать можно бесплатно. Plus стоит ${plus} за сотрудника в месяц, Ultra ${ultra}, но не меньше ${plusMin} и ${ultraMin} с компании. Начиная с ${STAFFEL_AB}-го сотрудника каждый следующий стоит дешевле. Настройка бесплатна. Для 15 сотрудников это ${plus15.replace(".", "\u00a0")} или ${ultra15.replace(".", "\u00a0")} в месяц. При оплате за год два месяца бесплатно. Все цены без НДС.`],
        ["Что такое гарантия пожеланий?", `Это добровольное дополнение к Plus и Ultra за ${garantie} без НДС, один раз. Двенадцать месяцев мы добавляем твои пожелания в Stundello, если они входят в рамки. Рамки открыто описаны на странице гарантии пожеланий. Она заканчивается сама.`],
        ["Кто считается сотрудником?", "Каждый сотрудник с доступом. Владельцы, диспетчеры и приглашённые клиенты не считаются. Stundello считает автоматически, сообщать ничего не нужно."],
        ["ИИ стоит отдельно?", "Нет. На вопросы Nello отвечает в любом тарифе. Начиная с Plus Nello планирует вместе с тобой: ты пишешь одно предложение, Nello готовит выезд, задачу или сообщение на подтверждение и предлагает замену, если кто-то выпал. В Ultra Nello по желанию сам распределяет смены."],
        ["Нужно ли сначала заказывать демо?", "Нет. Ты регистрируешься, создаёшь компанию и планируешь первый выезд, без разговора с продавцом. Хочешь просто посмотреть? Открой демо: примеры данных, аккаунт не нужен."],
      ]],
      ["Подтверждение и безопасность", [
        ["Что значит «защищено от подделки»?", "Каждая запись в рабочем журнале несёт контрольную сумму, в которую входит и сумма предыдущей записи, как цепочка. Если запись потом изменить, цепочка рвётся в этом месте, и приложение это показывает. На каждом PDF есть ещё и проверочный номер, по которому файл можно проверить на stundello.com/pruefen."],
        ["Моё местоположение отслеживается постоянно?", "Нет. Местоположение записывается только в отдельные моменты: в начале, на перерыве и в конце смены, при фото и заметках и во время обхода. В фоне ничего не отслеживается. Местоположение в реальном времени видно, только если ты сам им делишься и пока идёт твоя смена."],
        ["Может ли это видеть мой клиент?", "Да, если ты его пригласишь. Он видит свои объекты, проверки на них и отчёты, которые ты ему отправляешь. В отчёте для клиента есть также имена и время работы на его объекте."],
        ["Кто видит моё время?", "Ты и руководство твоей компании. Если оно отправляет клиенту отчёт, в нём есть твоё время работы на его объекте."],
        ["Где лежат мои данные?", "Твои данные и файлы лежат во Франкфурте-на-Майне. Какие поставщики услуг участвуют, в том числе из США, написано на странице о том, где лежат твои данные. В настройках ты видишь, что о тебе сохранено, скачиваешь это или удаляешь аккаунт."],
      ]],
      ["Работа и бухгалтерия", [
        ["Как считаются перерывы?", "«Перерыв» останавливает текущую смену, «Дальше» её продолжает. Перерывы вычитаются из рабочего времени и показаны в отчёте отдельно."],
        ["Можно ли выгрузить моё время?", "Да. Своё время ты скачиваешь в PDF или CSV, с перерывами и временем в пути. В PDF есть и заметки из смены."],
        ["Заменяет ли Stundello бухгалтерию?", "Нет. Stundello готовит расчёт зарплаты: в выгрузке для бухгалтерии стоит утверждённое время с доплатами за ночь, воскресенье и праздники. Это не сертифицированный расчёт. Для налогового консультанта есть отдельная выгрузка со временем и расходами."],
      ]],
      ["Переход и ИИ", [
        ["Я уже пользуюсь другим инструментом. Как перейти?", "Сотрудники, объекты и планы переходят вместе с тобой: загружаешь скриншоты, PDF, Excel, CSV или свой календарь, проверяешь список и сохраняешь. Прямого соединения с другими инструментами нет. На бесплатной проверке перехода мы покажем это за 20 минут на твоих данных."],
        ["Нужен ли мне свой ИИ для Stundello?", "Нет. Nello уже встроен. Начиная с Plus ты пишешь или говоришь, а Nello готовит выезды, задачи и отчёты на подтверждение. Если у тебя уже есть свой ИИ, например Claude, ChatGPT, Gemini или Muse, его можно дополнительно подключить к данным компании."],
      ]],
    ],
  },
};
const LOCALE: Record<Lang, string> = { de: "de_DE", en: "en_GB", pl: "pl_PL", ru: "ru_RU" };

export async function generateMetadata(): Promise<Metadata> {
  const lang = await getServerLang(), x = TEXTE[lang], title = `${x.titel} — ${BRAND.name}`;
  return {
    title, description: x.meta,
    alternates: { canonical: "/faq" },
    openGraph: { type: "website", url: "/faq", locale: LOCALE[lang], siteName: BRAND.name, title, description: x.og, images: [{ url: "/og-stundello.png?v=5", width: 1200, height: 630, alt: BRAND.name }] },
  };
}

/** Fragen im neuen Stil (Stefan, 31.12.2026): Suche, Themen, Antworten zum Aufklappen. */
export default async function FaqPage() {
  const lang = await getServerLang(), x = TEXTE[lang];
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": `${SITE_URL}/faq`,
    url: `${SITE_URL}/faq`,
    inLanguage: lang,
    mainEntity: x.gruppen.flatMap(([, fragen]) => fragen).map(([f, a]) => ({ "@type": "Question", name: f, acceptedAnswer: { "@type": "Answer", text: a } })),
  };
  return (
    <Seite ld={ld}>
      <Kopf h1={x.h1} grau={x.grau} satz={x.satz} tasten={[["/kontakt", x.taste]]} />
      <FragenListe groups={x.gruppen.map(([title, fragen]) => ({ title, items: fragen.map(([q, a]) => ({ q, a })) }))} />
    </Seite>
  );
}
