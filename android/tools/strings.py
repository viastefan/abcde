#!/usr/bin/env python3
"""Quelle aller App-Texte in vier Sprachen. Deutsch ist die Vorlage.

Aufruf (im Ordner android/):  python3 tools/strings.py
Schreibt app/src/main/res/values{,-en,-pl,-ru}/strings.xml und bricht ab,
wenn einer Sprache ein Schluessel fehlt. Neue Texte: hier eintragen, dann
das Skript laufen lassen — nie eine strings.xml von Hand aendern.
Polnisch und Russisch duzen wie das Deutsche.
"""
from pathlib import Path

LANGS = ["de", "en", "pl", "ru"]

S = {
    # ── Startbildschirm, Heute, Mehr (wie iPhone) ───────────────────────
    "welcome_claim": ["Schichten, die einfach laufen.", "Shifts that simply run.", "Zmiany, które po prostu działają.", "Смены, которые просто идут."],
    "site_photo": ["Bild des Objekts", "Picture of the site", "Zdjęcie obiektu", "Фото объекта"],
    "photo_take": ["Foto machen", "Take photo", "Zrób zdjęcie", "Сделать фото"],
    "photo_pick": ["Aus Galerie", "From gallery", "Z galerii", "Из галереи"],
    "photo_ideas": ["Vorschläge", "Suggestions", "Propozycje", "Варианты"],
    "photo_auto": ["Passendes Bild automatisch", "Matching picture automatically", "Pasujące zdjęcie automatycznie", "Подобрать фото автоматически"],
    "photo_none": ["Bild entfernen", "Remove picture", "Usuń zdjęcie", "Удалить фото"],
    "live_count": ["%1$d live", "%1$d live", "%1$d na miejscu", "%1$d на месте"],
    "since_time": ["seit %1$s Uhr", "since %1$s", "od %1$s", "с %1$s"],
    "copy": ["Kopieren", "Copy", "Kopiuj", "Копировать"],
    "copied": ["Kopiert", "Copied", "Skopiowano", "Скопировано"],
    "open": ["Öffnen", "Open", "Otwórz", "Открыть"],
    "remove": ["Entfernen", "Remove", "Usuń", "Убрать"],
    "group_ai": ["Aven und KI", "Aven and AI", "Aven i AI", "Aven и ИИ"],
    "aven_ask": ["Aven fragen", "Ask Aven", "Zapytaj Aven", "Спросить Aven"],
    "aven_placeholder": ["Frag Aven", "Ask Aven", "Zapytaj Aven", "Спроси Aven"],
    "aven_hello": ["Was steht an?", "What is on?", "Co jest do zrobienia?", "Что сегодня?"],
    "aven_hello_2": ["Frag einfach.", "Just ask.", "Po prostu zapytaj.", "Просто спроси."],
    "aven_idea_who": ["Wer arbeitet heute wo?", "Who is working where today?", "Kto dziś gdzie pracuje?", "Кто сегодня где работает?"],
    "aven_idea_open": ["Was ist diese Woche offen?", "What is open this week?", "Co jest otwarte w tym tygodniu?", "Что открыто на этой неделе?"],
    "aven_idea_task": ["Neue Aufgabe morgen: Fenster putzen, %1$s", "New task tomorrow: clean windows, %1$s", "Nowe zadanie na jutro: mycie okien, %1$s", "Новая задача на завтра: помыть окна, %1$s"],
    "aven_idea_next": ["Wann ist meine nächste Schicht?", "When is my next shift?", "Kiedy mam następną zmianę?", "Когда моя следующая смена?"],
    "aven_idea_todo": ["Was muss ich heute erledigen?", "What do I have to do today?", "Co mam dziś zrobić?", "Что мне нужно сделать сегодня?"],
    "aven_idea_hours": ["Wie viele Stunden habe ich diesen Monat?", "How many hours do I have this month?", "Ile mam godzin w tym miesiącu?", "Сколько у меня часов в этом месяце?"],
    "aven_new": ["Neues Gespräch", "New conversation", "Nowa rozmowa", "Новый разговор"],
    "aven_new_text": ["Das Gespräch mit Aven verschwindet von diesem Gerät.", "The conversation with Aven disappears from this device.", "Rozmowa z Aven zniknie z tego urządzenia.", "Разговор с Aven исчезнет с этого устройства."],
    "aven_new_yes": ["Neu beginnen", "Start again", "Zacznij od nowa", "Начать заново"],
    "aven_attached": ["%1$d angehängt", "%1$d attached", "Załączniki: %1$d", "Вложений: %1$d"],
    "aven_read_this": ["Schau dir das an.", "Have a look at this.", "Spójrz na to.", "Посмотри на это."],
    "aven_file_big": ["Die Dateien sind zu groß. Nimm weniger auf einmal.", "The files are too large. Use fewer at once.", "Pliki są za duże. Wybierz mniej naraz.", "Файлы слишком большие. Выбери меньше."],
    "aven_speak": ["Sprechen", "Speak", "Mów", "Говорить"],
    "aven_no_speech": ["Auf diesem Gerät gibt es keine Spracheingabe.", "There is no voice input on this device.", "To urządzenie nie ma wprowadzania głosowego.", "На этом устройстве нет голосового ввода."],
    "aven_report": ["Antwort melden", "Report answer", "Zgłoś odpowiedź", "Пожаловаться на ответ"],
    "aven_reported_short": ["Gemeldet", "Reported", "Zgłoszono", "Отправлено"],
    "aven_reported": ["Danke. Wir sehen uns die Antwort an.", "Thank you. We will look at the answer.", "Dziękujemy. Sprawdzimy tę odpowiedź.", "Спасибо. Мы посмотрим этот ответ."],
    "aven_do": ["Ausführen", "Carry out", "Wykonaj", "Выполнить"],
    "aven_consent_title": ["Darf Aven mitdenken?", "May Aven think along?", "Czy Aven może pomagać?", "Можно Aven подумать?"],
    "aven_consent_text": ["Für freie Antworten nutzt Aven ein Sprachmodell von Anthropic. Es bekommt deine Frage, deine Anhänge und die nötigen Daten deiner Firma. Ohne Erlaubnis antwortet Aven mit festen Regeln.", "For free answers Aven uses a language model from Anthropic. It receives your question, your attachments and the company data it needs. Without permission Aven answers with fixed rules.", "Do swobodnych odpowiedzi Aven używa modelu językowego firmy Anthropic. Otrzymuje on twoje pytanie, załączniki i potrzebne dane firmy. Bez zgody Aven odpowiada według stałych reguł.", "Для свободных ответов Aven использует языковую модель компании Anthropic. Она получает твой вопрос, вложения и нужные данные фирмы. Без разрешения Aven отвечает по готовым правилам."],
    "aven_privacy": ["Datenschutz lesen", "Read privacy policy", "Przeczytaj o prywatności", "Читать о защите данных"],
    "aven_allow": ["Erlauben", "Allow", "Zezwól", "Разрешить"],
    "aven_later": ["Nicht jetzt", "Not now", "Nie teraz", "Не сейчас"],
    "aven_permission": ["Sprachmodell erlaubt", "Language model allowed", "Model językowy dozwolony", "Языковая модель разрешена"],
    "connect_title": ["KI verbinden", "Connect AI", "Połącz AI", "Подключить ИИ"],
    "connect_head": ["Deine eigene KI arbeitet mit Stundello.", "Your own AI works with Stundello.", "Twoja własna AI pracuje z Stundello.", "Твой ИИ работает с Stundello."],
    "connect_step_copy": ["Adresse kopieren", "Copy the address", "Skopiuj adres", "Скопируй адрес"],
    "connect_step_open": ["Als Konnektor eintragen", "Add it as a connector", "Dodaj jako konektor", "Добавь как коннектор"],
    "connect_step_allow": ["Anmelden und erlauben", "Sign in and allow", "Zaloguj się i zezwól", "Войди и разреши"],
    "connect_copy": ["Adresse kopieren", "Copy address", "Kopiuj adres", "Копировать адрес"],
    "connect_prompt": ["Anweisung für deine KI kopieren", "Copy instructions for your AI", "Kopiuj instrukcję dla AI", "Копировать инструкцию для ИИ"],
    "connect_access": ["Zugänge", "Access", "Dostępy", "Доступы"],
    "connect_once": ["Neuer Zugang. Er wird nur jetzt angezeigt.", "New access. It is shown only now.", "Nowy dostęp. Widoczny tylko teraz.", "Новый доступ. Показывается только сейчас."],
    "connect_used": ["Zuletzt %1$s", "Last used %1$s", "Ostatnio %1$s", "Последний раз %1$s"],
    "connect_unused": ["Noch nicht benutzt", "Not used yet", "Jeszcze nieużywany", "Ещё не использован"],
    "connect_revoke": ["Widerrufen", "Revoke", "Cofnij", "Отозвать"],
    "connect_name": ["Name, z. B. Claude", "Name, e.g. Claude", "Nazwa, np. Claude", "Название, напр. Claude"],
    "connect_create": ["Zugang erzeugen", "Create access", "Utwórz dostęp", "Создать доступ"],
    "connect_activity": ["Was die KI zuletzt getan hat", "What the AI did last", "Co ostatnio zrobiła AI", "Что ИИ делал недавно"],
    "connect_revoke_title": ["Zugang widerrufen?", "Revoke access?", "Cofnąć dostęp?", "Отозвать доступ?"],
    "connect_revoke_text": ["%1$s kommt danach nicht mehr an eure Daten.", "%1$s can no longer reach your data afterwards.", "%1$s nie będzie już mieć dostępu do waszych danych.", "%1$s больше не получит доступ к вашим данным."],
    "ready": ["Bereit", "Ready", "Gotowe", "Готово"],
    "up_next": ["Als Nächstes", "Up next", "Następna", "Дальше"],
    "route": ["Route", "Directions", "Trasa", "Маршрут"],
    "start_elsewhere": ["Woanders starten", "Start elsewhere", "Zacznij gdzie indziej", "Начать в другом месте"],
    "start_named": ["%1$s starten", "Start %1$s", "Zacznij: %1$s", "Начать: %1$s"],
    "quick_access": ["Schnellzugriff", "Quick access", "Szybki dostęp", "Быстрый доступ"],
    "choose_site": ["Objekt wählen", "Choose a site", "Wybierz obiekt", "Выбери объект"],
    "no_site_yet": ["Es gibt noch kein Objekt.", "There is no site yet.", "Nie ma jeszcze obiektu.", "Объекта ещё нет."],
    "no_site_text": ["Sobald eins angelegt ist, startest du hier deine Schicht.", "Once one is added, you start your shift here.", "Gdy zostanie dodany, zaczniesz tu zmianę.", "Когда его создадут, ты начнёшь смену здесь."],
    "add_site": ["Objekt anlegen", "Add a site", "Dodaj obiekt", "Создать объект"],
    "all_tasks": ["Alle Aufgaben", "All tasks", "Wszystkie zadania", "Все задачи"],
    "open_count": ["%1$d offen, du packst das.", "%1$d open, you have got this.", "Do zrobienia: %1$d, dasz radę.", "Осталось: %1$d, ты справишься."],
    "all_done": ["Heute ist alles erledigt.", "Everything is done today.", "Na dziś wszystko zrobione.", "На сегодня всё сделано."],
    "plan_via_company": ["%1$s über deine Firma", "%1$s through your company", "%1$s przez twoją firmę", "%1$s через вашу компанию"],
    "app_section": ["App und Konto", "App and account", "Aplikacja i konto", "Приложение и аккаунт"],
    "working_now": ["Gerade im Einsatz", "Working now", "Teraz w pracy", "Сейчас на работе"],
    "open_play": ["Play Store öffnen", "Open Play Store", "Otwórz Sklep Play", "Открыть Play Маркет"],
    "help": ["Hilfe per E-Mail", "Help by email", "Pomoc e-mailem", "Помощь по почте"],
    # ── Bereiche (ui/web) ───────────────────────────────────────────────
    "yes": ["Ja", "Yes", "Tak", "Да"],
    "ok": ["Verstanden", "OK", "Rozumiem", "Понятно"],
    "cancel": ["Abbrechen", "Cancel", "Anuluj", "Отмена"],
    "hub_title": ["Alle Bereiche", "All areas", "Wszystkie obszary", "Все разделы"],
    "group_work": ["Betrieb", "Operations", "Firma na co dzień", "Работа фирмы"],
    "group_team": ["Team und Zeit", "Team and time", "Zespół i czas", "Команда и время"],
    "group_office": ["Büro", "Office", "Biuro", "Офис"],
    "area_walk": ["Rundgang", "Walkthrough", "Obchód", "Обход"],
    "area_inspections": ["Kontrollen", "Inspections", "Kontrole", "Проверки"],
    "area_keys": ["Schlüssel", "Keys", "Klucze", "Ключи"],
    "area_devices": ["Geräte", "Devices", "Urządzenia", "Устройства"],
    "area_special": ["Besonderes melden", "Report something unusual", "Zgłoś coś szczególnego", "Сообщить о необычном"],
    "report_special": ["Besonderes melden", "Report something unusual", "Zgłoś coś szczególnego", "Сообщить о необычном"],
    "area_materials": ["Material", "Supplies", "Materiały", "Материалы"],
    "area_forms": ["Formulare", "Forms", "Formularze", "Формы"],
    "area_incidents": ["Unfall melden", "Report an accident", "Zgłoś wypadek", "Сообщить о несчастном случае"],
    "area_complaints": ["Beanstandungen", "Complaints", "Reklamacje", "Замечания"],
    "first_up": ["Zuerst dran", "First up", "Najpierw", "Сначала"],
    "day_done": ["Alles erledigt", "All done", "Wszystko zrobione", "Всё готово"],
    "day_reported": ["an die Leitung gemeldet", "reported to management", "zgłoszono kierownictwu", "отправлено руководству"],
    "starts_in": ["Beginnt in %1$s", "Starts in %1$s", "Początek za %1$s", "Начало через %1$s"],
    "starts_now": ["Beginnt jetzt", "Starts now", "Zaczyna się teraz", "Начинается сейчас"],
    "span_hm": ["%1$d Std. %2$d Min.", "%1$d h %2$d min", "%1$d godz. %2$d min", "%1$d ч %2$d мин"],
    "span_h": ["%1$d Std.", "%1$d h", "%1$d godz.", "%1$d ч"],
    "span_m": ["%1$d Min.", "%1$d min", "%1$d min", "%1$d мин"],
    "hours_short": ["Std.", "h", "godz.", "ч"],
    "all_rooms": ["Alle %1$d Räume", "All %1$d rooms", "Wszystkie pomieszczenia: %1$d", "Все помещения: %1$d"],
    "area_approvals": ["Zeiten freigeben", "Approve times", "Zatwierdź czasy", "Подтвердить время"],
    "area_planning": ["Planung", "Planning", "Planowanie", "Планирование"],
    "area_absences": ["Abwesenheit", "Absences", "Nieobecności", "Отсутствие"],
    "area_earnings": ["Verdienst", "Earnings", "Zarobki", "Заработок"],
    "area_learn": ["Wissen", "Knowledge", "Wiedza", "Знания"],
    "area_progress": ["Fortschritt", "Progress", "Postępy", "Прогресс"],
    "area_market": ["Marktplatz", "Marketplace", "Rynek zleceń", "Биржа заказов"],
    "area_contracts": ["Verträge", "Contracts", "Umowy", "Договоры"],
    "area_invoices": ["Rechnungen", "Invoices", "Faktury", "Счета"],
    "area_documents": ["Dokumente", "Documents", "Dokumenty", "Документы"],
    "area_protocol": ["Protokoll", "Record", "Protokół", "Протокол"],
    "area_company": ["Firma", "Company", "Firma", "Фирма"],
    "open_area": ["%1$s öffnen", "Open %1$s", "Otwórz: %1$s", "Открыть: %1$s"],
    "choose_file": ["Foto oder Datei", "Photo or file", "Zdjęcie lub plik", "Фото или файл"],
    "file": ["Datei", "File", "Plik", "Файл"],
    "file_failed": ["Die Datei ließ sich nicht öffnen.", "The file could not be opened.", "Nie udało się otworzyć pliku.", "Не удалось открыть файл."],
    "file_too_big": ["Diese Datei geht nicht. Höchstens 25 MB.", "This file does not work. 25 MB at most.", "Ten plik nie działa. Najwyżej 25 MB.", "Этот файл не подходит. Не больше 25 МБ."],
    "web_missing": [
        "Für diesen Bereich braucht dein Gerät eine neue Version von „Android System WebView“. Aktualisiere sie im Play Store und versuch es nochmal.",
        "This area needs a recent version of “Android System WebView”. Update it in the Play Store and try again.",
        "Ten obszar wymaga nowej wersji „Android System WebView”. Zaktualizuj ją w Sklepie Play i spróbuj ponownie.",
        "Для этого раздела нужна новая версия «Android System WebView». Обнови её в Play Маркете и попробуй ещё раз.",
    ],

    # ── Chat: Anhänge und Sicherheit ────────────────────────────────────
    "attach": ["Anhängen", "Attach", "Załącz", "Прикрепить"],
    "attach_photo": ["Foto oder Video", "Photo or video", "Zdjęcie lub wideo", "Фото или видео"],
    "attach_file": ["Datei", "File", "Plik", "Файл"],
    "place_shared": ["Standort öffnen", "Open location", "Otwórz lokalizację", "Открыть место"],
    "message_removed": ["Nachricht entfernt", "Message removed", "Wiadomość usunięta", "Сообщение удалено"],
    "rules_title": ["So reden wir im Chat", "How we talk in chat", "Tak rozmawiamy na czacie", "Как мы общаемся в чате"],
    "rules_text": [
        "Freundlich und sachlich. Beleidigung, Hass, Drohungen und Belästigung haben hier keinen Platz. Du kannst jede Nachricht melden und jede Person blockieren.",
        "Friendly and factual. Insults, hate, threats and harassment have no place here. You can report any message and block any person.",
        "Życzliwie i rzeczowo. Obelgi, nienawiść, groźby i nękanie nie mają tu miejsca. Możesz zgłosić każdą wiadomość i zablokować każdą osobę.",
        "Дружелюбно и по делу. Оскорблениям, ненависти, угрозам и травле здесь не место. Можно пожаловаться на любое сообщение и заблокировать любого человека.",
    ],
    "rules_ok": ["Einverstanden", "Agreed", "Zgadzam się", "Согласен"],
    "blocked_text": ["Du hast %1$s blockiert.", "You blocked %1$s.", "Zablokowano: %1$s.", "Заблокировано: %1$s."],
    "unblock": ["Entsperren", "Unblock", "Odblokuj", "Разблокировать"],
    "block_person": ["%1$s blockieren", "Block %1$s", "Zablokuj: %1$s", "Заблокировать: %1$s"],
    "reason_insult": ["Beleidigung", "Insult", "Obraza", "Оскорбление"],
    "reason_harassment": ["Belästigung", "Harassment", "Nękanie", "Домогательство"],
    "reason_threat": ["Drohung oder Gewalt", "Threat or violence", "Groźba lub przemoc", "Угроза или насилие"],
    "reason_unfit": ["Unpassender Inhalt", "Inappropriate content", "Nieodpowiednia treść", "Неподходящее содержание"],
    "reason_other": ["Etwas anderes", "Something else", "Coś innego", "Другое"],
    "report_note": ["Was ist passiert? (freiwillig)", "What happened? (optional)", "Co się stało? (opcjonalnie)", "Что случилось? (необязательно)"],
    "report_block": ["%1$s auch blockieren", "Also block %1$s", "Zablokuj też: %1$s", "Также заблокировать: %1$s"],
    "report_send": ["Melden", "Report", "Zgłoś", "Пожаловаться"],
    "report_hint": [
        "Die Leitung sieht die Nachricht, den Grund und deinen Namen. Geht es um die einzige Leitung, sieht es das Stundello-Team. Die gemeldete Person bekommt davon keine Nachricht.",
        "Management sees the message, the reason and your name. If it is about the only manager, the Stundello team sees it. The reported person is not notified.",
        "Kierownictwo widzi wiadomość, powód i twoje imię. Jeśli chodzi o jedynego kierownika, widzi to zespół Stundello. Zgłoszona osoba nie dostaje powiadomienia.",
        "Руководство видит сообщение, причину и твоё имя. Если речь о единственном руководителе, это увидит команда Stundello. Человек, на которого пожаловались, не получит уведомления.",
    ],
    "reported_lead": ["Gemeldet. Deine Leitung sieht es sich an.", "Reported. Your manager will look at it.", "Zgłoszono. Kierownictwo to sprawdzi.", "Отправлено. Руководство посмотрит."],
    "reported_support": ["Gemeldet. Das Stundello-Team sieht es sich an.", "Reported. The Stundello team will look at it.", "Zgłoszono. Zespół Stundello to sprawdzi.", "Отправлено. Команда Stundello посмотрит."],
    "reports_title": ["Gemeldet", "Reported", "Zgłoszone", "Жалобы"],
    "reported_by": ["Gemeldet von %1$s", "Reported by %1$s", "Zgłasza: %1$s", "Жалоба от: %1$s"],
    "report_remove": ["Nachricht entfernen", "Remove message", "Usuń wiadomość", "Удалить сообщение"],
    "report_keep": ["Bleibt stehen", "Keep it", "Zostaje", "Оставить"],
    # ── Allgemein ───────────────────────────────────────────────────────
    "close": ["Schließen", "Close", "Zamknij", "Закрыть"],
    "retry": ["Nochmal versuchen", "Try again", "Spróbuj ponownie", "Повторить"],
    "loading": ["Lädt …", "Loading …", "Ładowanie …", "Загрузка …"],
    "today": ["Heute", "Today", "Dzisiaj", "Сегодня"],
    "tomorrow": ["Morgen", "Tomorrow", "Jutro", "Завтра"],
    "on": ["Ein", "On", "Wł.", "Вкл."],
    "off": ["Aus", "Off", "Wył.", "Выкл."],
    "done": ["Erledigt", "Done", "Zrobione", "Готово"],
    "open_state": ["Offen", "Open", "Do zrobienia", "Не сделано"],
    "selected": ["Gewählt", "Selected", "Wybrano", "Выбрано"],
    "expand": ["Aufklappen", "Expand", "Rozwiń", "Развернуть"],
    "collapse": ["Zuklappen", "Collapse", "Zwiń", "Свернуть"],
    "email": ["E-Mail-Adresse", "Email address", "Adres e-mail", "Адрес эл. почты"],
    "send": ["Senden", "Send", "Wyślij", "Отправить"],
    "error_network": [
        "Keine Verbindung. Prüfe dein Internet und versuch es nochmal.",
        "No connection. Check your internet and try again.",
        "Brak połączenia. Sprawdź internet i spróbuj ponownie.",
        "Нет соединения. Проверь интернет и попробуй ещё раз.",
    ],
    "error_generic": [
        "Das hat nicht geklappt. Bitte versuch es nochmal.",
        "That did not work. Please try again.",
        "Nie udało się. Spróbuj ponownie.",
        "Не получилось. Попробуй ещё раз.",
    ],
    "session_expired": [
        "Du wurdest abgemeldet. Bitte melde dich neu an.",
        "You were signed out. Please sign in again.",
        "Wylogowano cię. Zaloguj się ponownie.",
        "Ты вышел из аккаунта. Войди снова.",
    ],
    "unreachable_title": ["Keine Verbindung", "No connection", "Brak połączenia", "Нет соединения"],
    "unreachable_text": [
        "Stundello erreicht den Server gerade nicht. Deine Anmeldung bleibt erhalten.",
        "Stundello cannot reach the server right now. You stay signed in.",
        "Stundello nie może teraz połączyć się z serwerem. Pozostajesz zalogowany.",
        "Stundello сейчас не может связаться с сервером. Ты остаёшься в аккаунте.",
    ],
    "time_range": ["%1$s – %2$s Uhr", "%1$s – %2$s", "%1$s – %2$s", "%1$s – %2$s"],
    "time_from": ["Ab %1$s Uhr", "From %1$s", "Od %1$s", "С %1$s"],

    # ── Willkommen und Anmeldung ────────────────────────────────────────
    "demo_view": ["Demo ansehen", "View demo", "Zobacz demo", "Посмотреть демо"],
    "demo_text": [
        "Sieh dir Stundello mit Beispieldaten an. Nichts davon ist echt, du brauchst kein Konto.",
        "Look at Stundello with sample data. None of it is real and you need no account.",
        "Zobacz Schiftę z przykładowymi danymi. Nic z tego nie jest prawdziwe, nie potrzebujesz konta.",
        "Посмотри Stundello на примерах. Данные не настоящие, аккаунт не нужен.",
    ],
    "demo_as_worker": ["Als Mitarbeiter ansehen", "View as employee", "Zobacz jako pracownik", "Смотреть как сотрудник"],
    "demo_as_lead": ["Als Leitung ansehen", "View as manager", "Zobacz jako kierownik", "Смотреть как руководитель"],
    "demo_badge": ["Demo mit Beispieldaten", "Demo with sample data", "Demo z przykładowymi danymi", "Демо с примерами данных"],
    "demo_end": ["Demo beenden", "Leave demo", "Zakończ demo", "Выйти из демо"],
    "welcome_privacy_note": [
        "Mit der Anmeldung gelten unsere Datenschutzhinweise.",
        "By signing in you accept our privacy policy.",
        "Logując się, akceptujesz naszą politykę prywatności.",
        "Входя, ты принимаешь нашу политику конфиденциальности.",
    ],
    "privacy": ["Datenschutz", "Privacy policy", "Prywatność", "Конфиденциальность"],
    "imprint": ["Impressum", "Legal notice", "Dane firmy", "Выходные данные"],
    "login_title": ["Anmelden", "Sign in", "Logowanie", "Вход"],
    "login_text": [
        "Gib deine E-Mail-Adresse ein. Wir schicken dir einen Code mit 6 Ziffern, ein Passwort brauchst du nicht.",
        "Enter your email address. We send you a 6-digit code, you need no password.",
        "Wpisz swój adres e-mail. Wyślemy ci 6-cyfrowy kod, hasło nie jest potrzebne.",
        "Введи адрес эл. почты. Мы пришлём код из 6 цифр, пароль не нужен.",
    ],
    "send_code": ["Code senden", "Send code", "Wyślij kod", "Отправить код"],
    "code_sent": [
        "Der Code ist unterwegs an %1$s. Er gilt 10 Minuten.",
        "The code is on its way to %1$s. It is valid for 10 minutes.",
        "Kod jest w drodze na %1$s. Jest ważny 10 minut.",
        "Код отправлен на %1$s. Он действует 10 минут.",
    ],
    "code_label": ["Code mit 6 Ziffern", "6-digit code", "6-cyfrowy kod", "Код из 6 цифр"],
    "your_name": ["Dein Name", "Your name", "Twoje imię i nazwisko", "Твоё имя"],
    "need_name": [
        "Zu dieser Adresse gibt es noch kein Konto. Gib deinen Namen an, dann schicken wir dir einen neuen Code.",
        "There is no account for this address yet. Add your name and we send you a new code.",
        "Dla tego adresu nie ma jeszcze konta. Podaj imię i nazwisko, a wyślemy nowy kod.",
        "Для этого адреса ещё нет аккаунта. Укажи имя, и мы пришлём новый код.",
    ],
    "google_button": ["Mit Google anmelden", "Sign in with Google", "Zaloguj się przez Google", "Войти через Google"],
    "google_failed": ["Die Anmeldung mit Google hat nicht geklappt. Nimm kurz den Code per E-Mail.", "Signing in with Google didn't work. Please use the code by email.", "Logowanie przez Google nie udało się. Użyj kodu z e-maila.", "Не удалось войти через Google. Используйте код из письма."],
    "sign_in": ["Anmelden", "Sign in", "Zaloguj się", "Войти"],
    "resend_code": ["Neuen Code senden", "Send a new code", "Wyślij nowy kod", "Отправить новый код"],
    "other_email": ["Andere E-Mail-Adresse", "Use another email", "Inny adres e-mail", "Другой адрес"],
    "sign_out": ["Abmelden", "Sign out", "Wyloguj się", "Выйти"],

    # ── Leiste unten ────────────────────────────────────────────────────
    "tab_today": ["Heute", "Today", "Dzisiaj", "Сегодня"],
    "tab_tasks": ["Aufgaben", "Tasks", "Zadania", "Задачи"],
    "tab_plan": ["Plan", "Rota", "Grafik", "График"],
    "tab_chat": ["Chat", "Chat", "Czat", "Чат"],
    "tab_inbox": ["Eingang", "Inbox", "Skrzynka", "Входящие"],

    # ── Heute und Schicht ───────────────────────────────────────────────
    "hello_name": ["Hallo, %1$s", "Hello, %1$s", "Cześć, %1$s", "Привет, %1$s"],
    "where_today": ["Wo arbeitest du?", "Where are you working?", "Gdzie pracujesz?", "Где ты работаешь?"],
    "start_confirm_title": ["Schicht starten?", "Start shift?", "Zacząć zmianę?", "Начать смену?"],
    "start_confirm_message": ["%1$s. Deine Zeit läuft ab jetzt.", "%1$s. Your time starts now.", "%1$s. Twój czas liczy się od teraz.", "%1$s. Ваше время идёт с этого момента."],
    "start_confirm_go": ["Starten", "Start", "Zacznij", "Начать"],
    "start_shift": ["Schicht starten", "Start shift", "Zacznij zmianę", "Начать смену"],
    "running_since": ["Läuft seit %1$s Uhr", "Running since %1$s", "Trwa od %1$s", "Идёт с %1$s"],
    "paused_since": ["Pause seit %1$s Uhr", "On break since %1$s", "Przerwa od %1$s", "Перерыв с %1$s"],
    "break_total": ["Pause %1$s", "Break %1$s", "Przerwa %1$s", "Перерыв %1$s"],
    "pause": ["Pause", "Break", "Przerwa", "Перерыв"],
    "resume": ["Weiter", "Continue", "Dalej", "Продолжить"],
    "end_shift": ["Beenden", "End", "Zakończ", "Закончить"],
    "end_shift_title": ["Schicht beenden?", "End the shift?", "Zakończyć zmianę?", "Закончить смену?"],
    "worked_so_far": ["Gearbeitet: %1$s", "Worked: %1$s", "Przepracowano: %1$s", "Отработано: %1$s"],
    "condition_question": [
        "Wie war der Zustand vor Ort?",
        "How was the condition on site?",
        "Jaki był stan na miejscu?",
        "Каким было состояние на месте?",
    ],
    "condition_light": ["Leicht verschmutzt", "Lightly soiled", "Lekko zabrudzone", "Слегка загрязнено"],
    "condition_normal": ["Normal", "Normal", "Normalnie", "Обычно"],
    "condition_heavy": ["Stark verschmutzt", "Heavily soiled", "Mocno zabrudzone", "Сильно загрязнено"],
    "note_optional": ["Notiz für die Leitung, wenn du magst", "Note for your manager, if you like", "Notatka dla kierownika, jeśli chcesz", "Заметка для руководителя, если хочешь"],
    "end_now": ["Jetzt beenden", "End now", "Zakończ teraz", "Закончить сейчас"],
    "today_shifts": ["Heute gearbeitet", "Worked today", "Dzisiaj przepracowane", "Отработано сегодня"],
    "my_shift": ["Meine Schicht", "My shift", "Moja zmiana", "Моя смена"],
    "location_none": [
        "Kein Standort gefunden. Die Schicht wird ohne Standort erfasst.",
        "No location found. The shift is recorded without location.",
        "Nie znaleziono lokalizacji. Zmiana zostanie zapisana bez lokalizacji.",
        "Местоположение не найдено. Смена записана без него.",
    ],

    # ── Standort: Erklär-Seite vor dem System-Dialog ────────────────────
    "location_title": [
        "Standort bei Start und Ende",
        "Location at start and end",
        "Lokalizacja na początku i na końcu",
        "Местоположение в начале и в конце",
    ],
    "location_what": [
        "Stundello hält deinen Standort fest, wenn du eine Schicht startest und wenn du sie beendest. Sonst nur, wenn du ihn selbst brauchst, zum Beispiel beim Rundgang oder für Aufträge in deiner Nähe.",
        "Stundello records your location when you start a shift and when you end it. Otherwise only when you need it yourself, for example on a walkthrough or for jobs near you.",
        "Stundello zapisuje twoją lokalizację, gdy zaczynasz zmianę i gdy ją kończysz. Poza tym tylko wtedy, gdy sam jej potrzebujesz, na przykład przy obchodzie albo przy zleceniach w pobliżu.",
        "Stundello записывает твоё местоположение, когда ты начинаешь и заканчиваешь смену. В остальных случаях только когда оно нужно тебе самому, например при обходе или для заказов рядом.",
    ],
    "location_why": [
        "Wozu: Der Standort wird mit der Schicht gespeichert. So sieht die Leitung deiner Firma, dass Start und Ende am Einsatzort waren. Sichtbar ist er für dich und für die Leitung deiner Firma.",
        "Why: The location is stored with the shift. Your company’s management can see that start and end were on site. It is visible to you and to your company’s management.",
        "Po co: Lokalizacja jest zapisywana razem ze zmianą. Kierownictwo twojej firmy widzi, że początek i koniec były na miejscu pracy. Widzisz ją ty i kierownictwo twojej firmy.",
        "Зачем: местоположение сохраняется вместе со сменой. Руководство твоей компании видит, что начало и конец были на объекте. Его видишь ты и руководство твоей компании.",
    ],
    "location_never": [
        "Nie im Hintergrund, nie bei geschlossener App, kein Bewegungsverlauf. Keine Werbung, kein Verkauf an Dritte.",
        "Never in the background, never while the app is closed, no movement history. No advertising, no sale to third parties.",
        "Nigdy w tle, nigdy przy zamkniętej aplikacji, bez historii przemieszczania. Bez reklam, bez sprzedaży osobom trzecim.",
        "Никогда в фоне, никогда при закрытом приложении, без истории перемещений. Без рекламы, без продажи третьим лицам.",
    ],
    "location_optional": [
        "Du kannst ablehnen. Dann wird deine Schicht ohne Standort erfasst, alles andere funktioniert wie gewohnt. Ändern kannst du das jederzeit unter Mehr, Standort.",
        "You can decline. Your shift is then recorded without location and everything else works as usual. You can change this any time under More, Location.",
        "Możesz odmówić. Wtedy zmiana zostanie zapisana bez lokalizacji, a wszystko inne działa jak zwykle. Możesz to zmienić w każdej chwili w Więcej, Lokalizacja.",
        "Ты можешь отказаться. Тогда смена запишется без местоположения, всё остальное работает как обычно. Изменить это можно в любой момент: Ещё, Местоположение.",
    ],
    "location_required_title": ["Standort einschalten", "Turn on location", "Włącz lokalizację", "Включите геолокацию"],
    "location_required_text": [
        "Ohne Standort startet keine Schicht. Deine Firma verlangt ihn beim Start. Erfasst wird nur ein Punkt beim Start und einer beim Ende.",
        "A shift cannot start without location. Your company requires it at the start. Only one point at the start and one at the end are recorded.",
        "Bez lokalizacji zmiana się nie rozpocznie. Twoja firma wymaga jej przy starcie. Zapisywany jest tylko jeden punkt na początku i jeden na końcu.",
        "Без геолокации смена не начнётся. Ваша компания требует её при старте. Сохраняется только одна точка в начале и одна в конце.",
    ],
    "location_required_open": ["Einstellungen öffnen", "Open settings", "Otwórz ustawienia", "Открыть настройки"],
    "location_required_setting": ["Standort beim Schichtstart verlangen", "Require location at shift start", "Wymagaj lokalizacji przy starcie zmiany", "Требовать геолокацию при старте смены"],
    "setting_on": ["An", "On", "Wł.", "Вкл."],
    "setting_off": ["Aus", "Off", "Wył.", "Выкл."],
    "icons_setting": ["Zeichen", "Icons", "Ikony", "Значки"],
    "icons_line": ["Linie", "Line", "Linia", "Линии"],
    "icons_3d": ["3D", "3D", "3D", "3D"],
    "location_allow": ["Standort erlauben", "Allow location", "Zezwól na lokalizację", "Разрешить местоположение"],
    "location_decline": ["Ohne Standort fortfahren", "Continue without location", "Kontynuuj bez lokalizacji", "Продолжить без местоположения"],
    "location_setting": ["Standort", "Location", "Lokalizacja", "Местоположение"],
    "location_setting_hint": [
        "Der Standort wird nur beim Start und beim Ende einer Schicht erfasst, nie im Hintergrund.",
        "Location is only recorded when a shift starts and ends, never in the background.",
        "Lokalizacja jest zapisywana tylko na początku i na końcu zmiany, nigdy w tle.",
        "Местоположение записывается только в начале и в конце смены, никогда в фоне.",
    ],

    # ── Aufgaben ────────────────────────────────────────────────────────
    "tasks_empty_title": ["Keine Aufgaben", "No tasks", "Brak zadań", "Задач нет"],
    "tasks_empty_text": [
        "Sobald dir die Leitung etwas zuteilt, steht es hier.",
        "As soon as your manager assigns something, it shows up here.",
        "Gdy kierownik coś ci przydzieli, pojawi się tutaj.",
        "Когда руководитель что-то назначит, это появится здесь.",
    ],
    "tasks_earlier": ["Offen von früher", "Still open", "Zaległe", "Осталось с прошлых дней"],
    "tasks_upcoming": ["Demnächst", "Coming up", "Wkrótce", "Скоро"],
    "tasks_progress": ["%1$d von %2$d erledigt", "%1$d of %2$d done", "Zrobione: %1$d z %2$d", "Готово: %1$d из %2$d"],
    "due_at": ["bis %1$s Uhr", "by %1$s", "do %1$s", "до %1$s"],

    # ── Plan ────────────────────────────────────────────────────────────
    "plan_title": ["Mein Plan", "My rota", "Mój grafik", "Мой график"],
    "plan_empty_title": ["Nichts geplant", "Nothing planned", "Nic nie zaplanowano", "Ничего не запланировано"],
    "plan_empty_text": [
        "Deine kommenden Einsätze erscheinen hier, sobald die Leitung sie plant.",
        "Your upcoming shifts appear here as soon as your manager plans them.",
        "Twoje najbliższe zmiany pojawią się tutaj, gdy kierownik je zaplanuje.",
        "Твои ближайшие смены появятся здесь, когда руководитель их запланирует.",
    ],

    # ── Chat ────────────────────────────────────────────────────────────
    "chat_empty_title": ["Noch niemand da", "Nobody here yet", "Nikogo tu jeszcze nie ma", "Пока никого нет"],
    "chat_empty_text": [
        "Sobald dein Team in Stundello ist, kannst du hier schreiben.",
        "As soon as your team is in Stundello you can write here.",
        "Gdy twój zespół dołączy do Schifty, będziesz mógł tu pisać.",
        "Когда твоя команда появится в Stundello, здесь можно будет писать.",
    ],
    "chat_no_company": [
        "Der Chat läuft über deine Firma. Tritt zuerst einer Firma bei.",
        "Chat runs through your company. Join a company first.",
        "Czat działa w ramach firmy. Najpierw dołącz do firmy.",
        "Чат работает внутри компании. Сначала присоединись к компании.",
    ],
    "chat_no_messages": ["Noch keine Nachricht", "No message yet", "Brak wiadomości", "Сообщений пока нет"],
    "chat_start_title": ["Schreib die erste Nachricht", "Write the first message", "Napisz pierwszą wiadomość", "Напиши первое сообщение"],
    "chat_start_text": [
        "Nachrichten sehen nur ihr beide.",
        "Only the two of you see these messages.",
        "Te wiadomości widzicie tylko wy dwoje.",
        "Эти сообщения видите только вы двое.",
    ],
    "chat_placeholder": ["Nachricht", "Message", "Wiadomość", "Сообщение"],
    "message_options": ["Nachricht", "Message", "Wiadomość", "Сообщение"],
    "report_message": ["Nachricht melden", "Report message", "Zgłoś wiadomość", "Пожаловаться на сообщение"],
    "copy_text": ["Text kopieren", "Copy text", "Kopiuj tekst", "Копировать текст"],
    # Antworten, Sprachnachrichten, Ansagen (wie im Web: chat.reply*, chat.voice*, ann.*)
    "reply": ["Antworten", "Reply", "Odpowiedz", "Ответить"],
    "reply_to": ["Antwort an %1$s", "Replying to %1$s", "Odpowiedź do: %1$s", "Ответ для: %1$s"],
    "reply_self": ["Antwort an dich", "Replying to yourself", "Odpowiedź sobie", "Ответ себе"],
    "reply_cancel": ["Antwort verwerfen", "Cancel reply", "Anuluj odpowiedź", "Отменить ответ"],
    "you": ["Du", "You", "Ty", "Ты"],
    "voice_record": ["Sprachnachricht aufnehmen", "Record a voice message", "Nagraj wiadomość głosową", "Записать голосовое сообщение"],
    "voice_message": ["Sprachnachricht", "Voice message", "Wiadomość głosowa", "Голосовое сообщение"],
    "voice_on": ["Aufnahme läuft", "Recording", "Nagrywanie", "Идёт запись"],
    "voice_cancel": ["Aufnahme verwerfen", "Discard recording", "Odrzuć nagranie", "Удалить запись"],
    "voice_play": ["Abspielen", "Play", "Odtwórz", "Воспроизвести"],
    "voice_pause": ["Anhalten", "Pause", "Wstrzymaj", "Пауза"],
    "voice_bad": ["Lässt sich hier nicht abspielen", "Cannot be played here", "Nie można tu odtworzyć", "Здесь не воспроизводится"],
    "voice_denied": [
        "Das Mikrofon ist nicht freigegeben. Erlaube es in den Einstellungen des Geräts.",
        "The microphone is not allowed. Allow it in the device settings.",
        "Mikrofon nie jest dozwolony. Zezwól na niego w ustawieniach urządzenia.",
        "Микрофон не разрешён. Разреши его в настройках устройства.",
    ],
    "voice_none": [
        "Auf diesem Gerät ist keine Aufnahme möglich.",
        "Recording is not possible on this device.",
        "Nagrywanie nie jest możliwe na tym urządzeniu.",
        "На этом устройстве запись невозможна.",
    ],
    "voice_unsent": ["Nicht gesendet", "Not sent", "Nie wysłano", "Не отправлено"],
    "voice_resend": ["Noch einmal senden", "Send again", "Wyślij ponownie", "Отправить ещё раз"],
    "ann_title": ["Ansagen", "Announcements", "Ogłoszenia", "Объявления"],
    "ann_empty_title": ["Noch keine Ansage", "No announcement yet", "Brak ogłoszeń", "Объявлений пока нет"],
    "ann_empty_lead": [
        "Schreib unten, was alle wissen müssen. Du siehst danach, wer es gelesen hat.",
        "Write below what everyone needs to know. You will then see who has read it.",
        "Napisz poniżej, co wszyscy muszą wiedzieć. Potem zobaczysz, kto to przeczytał.",
        "Напиши ниже то, что должны знать все. Потом ты увидишь, кто прочитал.",
    ],
    "ann_empty": [
        "Noch keine Ansage von der Leitung",
        "No announcement from management yet",
        "Brak ogłoszeń od kierownictwa",
        "От руководства пока нет объявлений",
    ],
    "ann_write": ["Ansage an alle", "Announcement to everyone", "Ogłoszenie do wszystkich", "Объявление для всех"],
    "ann_send": ["Ansage senden", "Send announcement", "Wyślij ogłoszenie", "Отправить объявление"],
    "ann_confirm": ["Gelesen", "Read", "Przeczytane", "Прочитано"],
    "ann_confirmed": ["Bestätigt: %1$s", "Confirmed: %1$s", "Potwierdzono: %1$s", "Подтверждено: %1$s"],
    "ann_read_of": ["%1$d von %2$d haben gelesen", "%1$d of %2$d have read it", "Przeczytało %1$d z %2$d", "Прочитали %1$d из %2$d"],
    "ann_all_read": ["Alle haben gelesen", "Everyone has read it", "Wszyscy przeczytali", "Прочитали все"],
    "ann_nobody": ["Noch niemand im Team", "Nobody in the team yet", "W zespole nie ma jeszcze nikogo", "В команде пока никого нет"],
    "ann_open": ["Noch offen", "Not yet read", "Jeszcze nie przeczytali", "Ещё не прочитали"],
    "ann_read": ["Gelesen", "Read", "Przeczytali", "Прочитали"],
    "today_at": ["Heute, %1$s", "Today, %1$s", "Dzisiaj, %1$s", "Сегодня, %1$s"],

    # ── Eingang ─────────────────────────────────────────────────────────
    "inbox_empty_title": ["Nichts Neues", "Nothing new", "Nic nowego", "Ничего нового"],
    "inbox_empty_text": [
        "Hinweise zu Schichten, Aufgaben und Nachrichten landen hier.",
        "Notices about shifts, tasks and messages land here.",
        "Tu trafiają informacje o zmianach, zadaniach i wiadomościach.",
        "Сюда приходят уведомления о сменах, задачах и сообщениях.",
    ],
    "mark_all_read": ["Alle gelesen", "Mark all read", "Wszystkie przeczytane", "Прочитать все"],
    "archive": ["Archivieren", "Archive", "Archiwizuj", "В архив"],

    # ── Stundenzettel ───────────────────────────────────────────────────
    "timesheet_title": ["Stundenzettel", "Timesheet", "Karta czasu pracy", "Табель"],
    "timesheet_empty": ["Keine Schichten in diesem Monat", "No shifts this month", "Brak zmian w tym miesiącu", "В этом месяце смен нет"],
    "open_pdf": ["PDF öffnen", "Open PDF", "Otwórz PDF", "Открыть PDF"],
    "share_pdf": ["PDF teilen", "Share PDF", "Udostępnij PDF", "Поделиться PDF"],
    "month_prev": ["Monat davor", "Previous month", "Poprzedni miesiąc", "Предыдущий месяц"],
    "month_next": ["Monat danach", "Next month", "Następny miesiąc", "Следующий месяц"],

    # ── Leitung ─────────────────────────────────────────────────────────
    "overview_present": ["%1$d von %2$d arbeiten gerade", "%1$d of %2$d working now", "Teraz pracuje %1$d z %2$d", "Сейчас работают %1$d из %2$d"],
    "overview_hint": ["Stand von eben. Zieh nach unten zum Neuladen.", "As of just now. Pull down to refresh.", "Stan sprzed chwili. Przeciągnij w dół, aby odświeżyć.", "Данные на сейчас. Потяни вниз, чтобы обновить."],
    "working_since": ["Arbeitet seit %1$s Uhr", "Working since %1$s", "Pracuje od %1$s", "Работает с %1$s"],
    "finished_at": ["Fertig seit %1$s Uhr", "Finished at %1$s", "Skończone o %1$s", "Закончено в %1$s"],
    "planned_range": ["Geplant %1$s – %2$s Uhr", "Planned %1$s – %2$s", "Plan: %1$s – %2$s", "По графику %1$s – %2$s"],
    "planned_from": ["Geplant ab %1$s Uhr", "Planned from %1$s", "Plan: od %1$s", "По графику с %1$s"],
    "not_working": ["Heute nicht im Einsatz", "Not working today", "Dziś nie pracuje", "Сегодня не работает"],
    "team_title": ["Team", "Team", "Zespół", "Команда"],
    "team_empty_title": ["Noch kein Team", "No team yet", "Jeszcze brak zespołu", "Команды пока нет"],
    "team_empty_text": [
        "Lade dein Team in der Web-Ansicht von Stundello ein.",
        "Invite your team in the web view of Stundello.",
        "Zaproś zespół w wersji przeglądarkowej Schifty.",
        "Пригласи команду в веб-версии Stundello.",
    ],
    "pk_working": ["Im Einsatz", "On shift", "W pracy", "На смене"],
    "pk_month": ["Dieser Monat", "This month", "Ten miesiąc", "Этот месяц"],
    "pk_shifts": ["Schichten", "Shifts", "Zmiany", "Смены"],
    "pk_since": ["Dabei seit", "Joined", "W zespole od", "В команде с"],
    "pk_message": ["Nachricht", "Message", "Wiadomość", "Сообщение"],
    "pk_rating": ["Bewertung", "Rating", "Ocena", "Оценка"],
    "pk_mine": ["Meine Karte", "My card", "Moja karta", "Моя карточка"],
    "pk_name": ["Dein Name", "Your name", "Twoje imię", "Твоё имя"],
    "pk_about": ["Ein Satz über dich", "One sentence about you", "Jedno zdanie o tobie", "Одно предложение о себе"],
    "pk_preview": ["Die Karte oben ist die Vorschau: so sehen dich Team und Leitung.", "The card above is the preview: this is how your team and lead see you.", "Karta powyżej to podgląd: tak widzą cię zespół i kierownictwo.", "Карточка выше и есть предпросмотр: так тебя видят команда и руководство."],
    "pk_call": ["Anrufen", "Call", "Zadzwoń", "Позвонить"],
    "role_lead": ["Leitung", "Manager", "Kierownik", "Руководитель"],
    "role_worker": ["Mitarbeit", "Employee", "Pracownik", "Сотрудник"],
    "role_client": ["Auftraggeber", "Client", "Zleceniodawca", "Заказчик"],
    "sites_title": ["Objekte", "Sites", "Obiekty", "Объекты"],

    # ── Mehr ────────────────────────────────────────────────────────────
    "settings_title": ["Mehr", "More", "Więcej", "Ещё"],
    "language": ["Sprache", "Language", "Język", "Язык"],
    "language_system": ["Gerätesprache", "Device language", "Język urządzenia", "Язык устройства"],
    "appearance": ["Darstellung", "Appearance", "Wygląd", "Оформление"],
    "theme_system": ["Wie das Gerät", "Same as device", "Jak urządzenie", "Как на устройстве"],
    "theme_light": ["Hell", "Light", "Jasny", "Светлое"],
    "theme_dark": ["Dunkel", "Dark", "Ciemny", "Тёмное"],
    "export_data": ["Meine Daten exportieren", "Export my data", "Eksportuj moje dane", "Экспорт моих данных"],
    "plan_managed": [
        "Der Tarif deiner Firma wird von der Firmenleitung verwaltet.",
        "Your company’s plan is managed by the company owner.",
        "Planem twojej firmy zarządza właściciel firmy.",
        "Тарифом компании управляет её владелец.",
    ],
    "version": ["Stundello %1$s", "Stundello %1$s", "Stundello %1$s", "Stundello %1$s"],
    "delete_account": ["Konto löschen", "Delete account", "Usuń konto", "Удалить аккаунт"],
    "delete_what": [
        "Dein Konto wird sofort und endgültig gelöscht: dein Zugang, dein Profil, deine Hinweise und deine Verträge in Stundello.",
        "Your account is deleted immediately and permanently: your access, your profile, your notices and your contracts in Stundello.",
        "Twoje konto zostanie usunięte natychmiast i na stałe: dostęp, profil, powiadomienia i umowy w Schifcie.",
        "Аккаунт удаляется сразу и навсегда: доступ, профиль, уведомления и договоры в Stundello.",
    ],
    "delete_kept": [
        "Arbeitszeiten, die du für eine Firma erfasst hast, bleiben bei dieser Firma. Sie muss sie nach dem Gesetz aufbewahren (Mindestlohngesetz § 17, Steuerrecht). Ohne Firma werden auch deine Zeiten gelöscht.",
        "Working times you recorded for a company stay with that company. It is legally required to keep them (German Minimum Wage Act § 17, tax law). Without a company your times are deleted too.",
        "Czas pracy zapisany dla firmy pozostaje w tej firmie. Musi go przechowywać zgodnie z prawem (niemiecka ustawa o płacy minimalnej § 17, prawo podatkowe). Bez firmy usuwane są także twoje czasy.",
        "Рабочее время, записанное для компании, остаётся у неё. Она обязана хранить его по закону (немецкий закон о минимальной оплате труда § 17, налоговое право). Без компании удаляется и твоё время.",
    ],
    "delete_confirm_hint": [
        "Tippe zur Bestätigung deine E-Mail-Adresse ein: %1$s",
        "Type your email address to confirm: %1$s",
        "Aby potwierdzić, wpisz swój adres e-mail: %1$s",
        "Для подтверждения введи свой адрес эл. почты: %1$s",
    ],
    "delete_now": ["Konto endgültig löschen", "Delete account permanently", "Usuń konto na stałe", "Удалить аккаунт навсегда"],
    "delete_on_web": ["Lieber im Browser löschen", "Delete in the browser instead", "Usuń w przeglądarce", "Удалить в браузере"],
    "delete_demo": [
        "Das hier ist das Demo-Konto mit Beispieldaten. Es wird nicht gelöscht. In einem echten Konto gibst du an dieser Stelle deine E-Mail-Adresse ein und löschst dein Konto sofort.",
        "This is the demo account with sample data. It is not deleted. In a real account you type your email address here and delete your account right away.",
        "To jest konto demo z przykładowymi danymi. Nie zostanie usunięte. W prawdziwym koncie wpisujesz tutaj swój adres e-mail i od razu usuwasz konto.",
        "Это демо-аккаунт с примерами данных. Он не удаляется. В настоящем аккаунте здесь вводится адрес эл. почты, и аккаунт удаляется сразу.",
    ],
    "account_deleted": ["Dein Konto ist gelöscht.", "Your account is deleted.", "Twoje konto zostało usunięte.", "Твой аккаунт удалён."],
}

# Mengen-Texte: (one, few, many, other) je Sprache; Deutsch/Englisch nutzen nur one/other.
P = {
    "shift_count": {
        "de": {"one": "%d Schicht", "other": "%d Schichten"},
        "en": {"one": "%d shift", "other": "%d shifts"},
        "pl": {"one": "%d zmiana", "few": "%d zmiany", "many": "%d zmian", "other": "%d zmiany"},
        "ru": {"one": "%d смена", "few": "%d смены", "many": "%d смен", "other": "%d смены"},
    },
}

BANNED = ["stempel", "macher"]


def esc(text: str) -> str:
    text = text.replace("\\", "\\\\").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    text = text.replace("'", "\\'").replace('"', '\\"').replace("\n", "\\n")
    if text[:1] in ("?", "@"):
        text = "\\" + text
    return text


def main() -> None:
    res = Path(__file__).resolve().parents[1] / "app/src/main/res"
    for i, lang in enumerate(LANGS):
        lines = ['<?xml version="1.0" encoding="utf-8"?>', "<!-- Erzeugt von tools/strings.py — nicht von Hand ändern. -->", "<resources>"]
        if lang == "de":
            lines.append('    <string name="app_name" translatable="false">Stundello</string>')
        for key, values in S.items():
            assert len(values) == len(LANGS), f"{key}: {len(values)} statt {len(LANGS)} Sprachen"
            value = values[i]
            assert value.strip(), f"{key}/{lang} ist leer"
            for word in BANNED:
                assert word not in value.lower(), f"verbotenes Wort in {key}/{lang}"
            lines.append(f'    <string name="{key}">{esc(value)}</string>')
        for key, per_lang in P.items():
            lines.append(f'    <plurals name="{key}">')
            for quantity, value in per_lang[lang].items():
                lines.append(f'        <item quantity="{quantity}">{esc(value)}</item>')
            lines.append("    </plurals>")
        lines.append("</resources>")
        folder = res / ("values" if lang == "de" else f"values-{lang}")
        folder.mkdir(parents=True, exist_ok=True)
        (folder / "strings.xml").write_text("\n".join(lines) + "\n", encoding="utf-8")
        print(lang, len(S), "Texte")


if __name__ == "__main__":
    main()
