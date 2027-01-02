/** Worte in den Spots, je Sprache. Kurz, sie stehen groß im Bild. Zahlen und Namen sind die Beispieldaten der ganzen Website. */
export type SpotTexte = {
  frage: string; schaut: string; nein1: string; nein2: string; ja: string; lena: string; zeit: string; erledigt: string;
  start: string; gestartet: string; pause: string; ende: string; laeuft: string; proto: string; pruef: string; stimmt: string; alles: string;
  lohn: string; vertrag: string; std: string; frei: string; ort: string; weg: string; bestaetigt: string; dazwischen: string; nichts: string;
  team: string; objekte: string; plan: string; da: string; zeiten: string; chat: string; tasche: string;
  starten: string; wert: string; zettel: string; freigeben: string; leute: string; netto: string;
  je: string; immer: string; ab: string; kuendbar: string; mit: string; einrichtung: string;
};
export const TEXTE: Record<string, SpotTexte> = {
  de: { frage: "Wer kann morgen früh die Praxis übernehmen?", schaut: "Schaut in den Plan", nein1: "schon eingeteilt", nein2: "Ruhezeit", ja: "frei ab 6 Uhr", lena: "Lena.", zeit: "6 bis 8 Uhr.", erledigt: "Erledigt",
    start: "Start", gestartet: "Schicht gestartet", pause: "Pause", ende: "Ende", laeuft: "Läuft.", proto: "Arbeitsprotokoll", pruef: "Prüfsumme", stimmt: "Stimmt.", alles: "Alles drin.",
    lohn: "Stundenlohn", vertrag: "Laut Vertrag", std: "Stunden", frei: "Freigegeben", ort: "Büro am Stadtpark", weg: "Unterwegs zum Objekt", bestaetigt: "Standort bestätigt", dazwischen: "Dazwischen", nichts: "nichts.",
    team: "Team.", objekte: "Objekte.", plan: "Plan.", da: "Alles da.", zeiten: "Zeiten.", chat: "Chat.", tasche: "In der Hosentasche.",
    starten: "Schicht starten", wert: "Lohnwert", zettel: "Stundenzettel · Dezember", freigeben: "Freigeben", leute: "Mitarbeiter", netto: "im Monat, netto",
    je: "je Mitarbeiter und Monat, netto", immer: "kostenlos, für immer", ab: "ab {p} € im Monat, netto", kuendbar: "Monatlich kündbar.", mit: "KI inklusive.", einrichtung: "Einrichtung 0 €." },
  en: { frage: "Who can take the practice tomorrow morning?", schaut: "Checking the schedule", nein1: "already booked", nein2: "rest period", ja: "free from 6", lena: "Lena.", zeit: "6 to 8 am.", erledigt: "Done",
    start: "Start", gestartet: "Shift started", pause: "Break", ende: "End", laeuft: "Running.", proto: "Work log", pruef: "Checksum", stimmt: "It matches.", alles: "All in there.",
    lohn: "Hourly wage", vertrag: "As per contract", std: "hours", frei: "Approved", ort: "Park office", weg: "On the way", bestaetigt: "Location confirmed", dazwischen: "In between,", nichts: "nothing.",
    team: "Team.", objekte: "Sites.", plan: "Schedule.", da: "All there.", zeiten: "Hours.", chat: "Chat.", tasche: "In your pocket.",
    starten: "Start shift", wert: "Wage value", zettel: "Timesheet · December", freigeben: "Approve", leute: "employees", netto: "a month, net",
    je: "per employee and month, net", immer: "free, forever", ab: "from €{p} a month, net", kuendbar: "Cancel monthly.", mit: "AI included.", einrichtung: "Setup €0." },
  ru: { frage: "Кто может завтра утром взять клинику?", schaut: "Смотрит план", nein1: "уже занят", nein2: "время отдыха", ja: "свободна с 6", lena: "Лена.", zeit: "С 6 до 8.", erledigt: "Готово",
    start: "Начало", gestartet: "Смена начата", pause: "Пауза", ende: "Конец", laeuft: "Идёт.", proto: "Протокол", pruef: "Контрольная сумма", stimmt: "Совпадает.", alles: "Всё внутри.",
    lohn: "Ставка в час", vertrag: "По договору", std: "часов", frei: "Утверждено", ort: "Офис у парка", weg: "В пути к объекту", bestaetigt: "Место подтверждено", dazwischen: "Между ними", nichts: "ничего.",
    team: "Команда.", objekte: "Объекты.", plan: "План.", da: "Всё на месте.", zeiten: "Время.", chat: "Чат.", tasche: "В кармане.",
    starten: "Начать смену", wert: "Стоимость зарплаты", zettel: "Табель · декабрь", freigeben: "Утвердить", leute: "сотрудников", netto: "в месяц, нетто",
    je: "за сотрудника в месяц, нетто", immer: "бесплатно, навсегда", ab: "от {p} € в месяц, нетто", kuendbar: "Отмена каждый месяц.", mit: "ИИ включён.", einrichtung: "Запуск 0 €." },
  pl: { frage: "Kto może jutro rano przejąć przychodnię?", schaut: "Sprawdza grafik", nein1: "już zaplanowany", nein2: "czas odpoczynku", ja: "wolna od 6", lena: "Lena.", zeit: "Od 6 do 8.", erledigt: "Gotowe",
    start: "Start", gestartet: "Zmiana rozpoczęta", pause: "Przerwa", ende: "Koniec", laeuft: "Trwa.", proto: "Protokół pracy", pruef: "Suma kontrolna", stimmt: "Zgadza się.", alles: "Wszystko w środku.",
    lohn: "Stawka godzinowa", vertrag: "Według umowy", std: "godzin", frei: "Zatwierdzone", ort: "Biuro przy parku", weg: "W drodze do obiektu", bestaetigt: "Lokalizacja potwierdzona", dazwischen: "Pomiędzy", nichts: "nic.",
    team: "Zespół.", objekte: "Obiekty.", plan: "Grafik.", da: "Wszystko jest.", zeiten: "Godziny.", chat: "Czat.", tasche: "W kieszeni.",
    starten: "Rozpocznij zmianę", wert: "Wartość wynagrodzenia", zettel: "Karta czasu · grudzień", freigeben: "Zatwierdź", leute: "pracowników", netto: "miesięcznie, netto",
    je: "za pracownika miesięcznie, netto", immer: "bezpłatnie, na zawsze", ab: "od {p} € miesięcznie, netto", kuendbar: "Rezygnacja co miesiąc.", mit: "AI w cenie.", einrichtung: "Wdrożenie 0 €." },
};
