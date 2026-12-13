import { readLang } from "./i18n/client";
import type { Lang } from "./i18n/core";

/**
 * Abschluss-Sätze beim SCHICHTENDE (Stefan, 12.12.2026, 11:17 Uhr):
 * Zum Feierabend-Pop-up „Endlich geschafft!" gehört immer ein ANDERER
 * Satz — gleiches Shuffle-Bag-Prinzip wie bei den Start-Sätzen
 * (lib/motivation.ts): Jeder Satz kommt genau einmal dran, bevor der
 * Beutel neu mischt; keine direkte Wiederholung, auch nicht über
 * App-Starts hinweg (Bag im localStorage, eigene Schlüssel).
 * Ton: warm, anerkennend, ruhig — Feierabend darf sich gut anfühlen.
 */
export const SCHLUSS_SAETZE: string[] = [
  "Alles erledigt. Jetzt ist Feierabend — deiner.",
  "Gute Arbeit. Der Rest des Tages gehört dir.",
  "Geschafft — und gut gemacht, wie immer.",
  "Deine Schicht ist im Kasten. Zeit für dich.",
  "Alles an seinem Platz. Du kannst loslassen.",
  "Starke Arbeit heute. Ruh dich aus.",
  "Fertig. Der Feierabend hat dich verdient.",
  "Alles sauber, alles erledigt — alles gut.",
  "Du hast heute wieder den Unterschied gemacht.",
  "Schicht geschafft, Kopf frei. Schönen Feierabend!",
  "Gut gemacht. Morgen ist ein neuer Tag.",
  "Deine Sorgfalt sieht man — auch heute wieder.",
  "Alles erledigt, nichts vergessen. Feierabend!",
  "Heute hast du wieder Räume in Orte verwandelt.",
  "Ausgezeichnete Arbeit. Jetzt: Füße hoch.",
  "Der Tag ist rund — dank dir.",
  "Alles im grünen Bereich. Genieß deinen Abend.",
  "Verlässlich wie immer. Schönen Feierabend!",
  "Deine Arbeit zählt. Heute ganz besonders.",
  "Geschafft! Der Rest des Tages ist deiner.",
  "Alles getan, was zu tun war — und gut.",
  "Ein guter Tag endet mit einem guten Gefühl.",
  "Du kannst stolz auf heute sein.",
  "Alles abgeschlossen. Zeit für die schönen Dinge.",
  "Handwerk mit Herz — heute wieder bewiesen.",
  "Ruhe dich aus. Du hast es dir verdient.",
  "Alles an Ort und Stelle. Feierabend!",
  "Heute lief es — weil du da warst.",
  "Gute Arbeit hinterlässt Spuren. Deine sieht man.",
  "Schicht beendet, alles dokumentiert, alles gut.",
  "Der Abend gehört jetzt dir und deinen Leuten.",
  "Alles erledigt. Ein ruhiges Gewissen inklusive.",
  "Stark gestartet, stark abgeschlossen.",
  "Deine Ruhe und Sorgfalt: heute wieder Gold wert.",
  "Feierabend! Morgen geht es mit frischer Kraft weiter.",
  "Alles geschafft — und das in deinem Tempo.",
];

/** Dieselben Sätze in EN/PL/RU, gleiche Reihenfolge (der Beutel speichert nur Indizes). */
const SAETZE_EN: string[] = [
  "All done. Now it's your time off.",
  "Good work. The rest of the day is yours.",
  "Done — and well done, as always.",
  "Your shift is in the bag. Time for you.",
  "Everything in its place. You can let go.",
  "Strong work today. Get some rest.",
  "Finished. You've earned your evening.",
  "All clean, all done — all good.",
  "You made the difference again today.",
  "Shift done, mind clear. Enjoy your evening!",
  "Well done. Tomorrow is a new day.",
  "Your care shows — today again.",
  "All done, nothing forgotten. Time off!",
  "Today you turned rooms into places again.",
  "Excellent work. Now: feet up.",
  "The day is complete — thanks to you.",
  "Everything's on track. Enjoy your evening.",
  "Reliable as always. Enjoy your evening!",
  "Your work matters. Especially today.",
  "Done! The rest of the day is yours.",
  "Everything that needed doing is done — and done well.",
  "A good day ends with a good feeling.",
  "You can be proud of today.",
  "All wrapped up. Time for the nice things.",
  "Craft with heart — proven again today.",
  "Get some rest. You've earned it.",
  "Everything in its place. Time off!",
  "Today went well — because you were there.",
  "Good work leaves a mark. Yours shows.",
  "Shift ended, all recorded, all good.",
  "The evening belongs to you and your people now.",
  "All done. A clear conscience included.",
  "Strong start, strong finish.",
  "Your calm and care: worth gold again today.",
  "Time off! Tomorrow you'll go on with fresh energy.",
  "All done — and at your own pace.",
];
const SAETZE_PL: string[] = [
  "Wszystko zrobione. Teraz fajrant — twój.",
  "Dobra robota. Reszta dnia należy do ciebie.",
  "Zrobione — i dobrze zrobione, jak zawsze.",
  "Twoja zmiana zaliczona. Czas dla ciebie.",
  "Wszystko na swoim miejscu. Możesz odpuścić.",
  "Świetna robota dziś. Odpocznij.",
  "Koniec. Zasłużyłeś na wolny wieczór.",
  "Wszystko czyste, wszystko zrobione — wszystko gra.",
  "Dziś znowu zrobiłeś różnicę.",
  "Zmiana zaliczona, głowa wolna. Miłego wieczoru!",
  "Dobra robota. Jutro nowy dzień.",
  "Twoją staranność widać — dziś też.",
  "Wszystko zrobione, nic nie zapomniane. Fajrant!",
  "Dziś znowu zamieniłeś pomieszczenia w miejsca.",
  "Doskonała robota. Teraz: nogi w górę.",
  "Dzień jest pełny — dzięki tobie.",
  "Wszystko gra. Miłego wieczoru.",
  "Niezawodny jak zawsze. Miłego wieczoru!",
  "Twoja praca się liczy. Dziś szczególnie.",
  "Zrobione! Reszta dnia jest twoja.",
  "Zrobione wszystko, co trzeba — i to dobrze.",
  "Dobry dzień kończy się dobrym uczuciem.",
  "Możesz być dumny z dzisiejszego dnia.",
  "Wszystko zamknięte. Czas na przyjemności.",
  "Fach z sercem — dziś znowu udowodnione.",
  "Odpocznij. Zasłużyłeś.",
  "Wszystko na swoim miejscu. Fajrant!",
  "Dziś poszło dobrze — bo byłeś na miejscu.",
  "Dobra praca zostawia ślad. Twój widać.",
  "Zmiana zakończona, wszystko zapisane, wszystko gra.",
  "Wieczór należy teraz do ciebie i twoich bliskich.",
  "Wszystko zrobione. Spokojne sumienie w zestawie.",
  "Mocny start, mocny finisz.",
  "Twój spokój i staranność: dziś znowu na wagę złota.",
  "Fajrant! Jutro dalej z nową energią.",
  "Wszystko zrobione — i to w twoim tempie.",
];
const SAETZE_RU: string[] = [
  "Всё готово. Теперь отдых — твой.",
  "Хорошая работа. Остаток дня — твой.",
  "Готово — и отлично, как всегда.",
  "Смена закрыта. Время для себя.",
  "Всё на своих местах. Можно выдохнуть.",
  "Сильная работа сегодня. Отдыхай.",
  "Готово. Ты заслужил отдых.",
  "Всё чисто, всё сделано — всё хорошо.",
  "Ты сегодня снова сделал разницу.",
  "Смена позади, голова свободна. Хорошего вечера!",
  "Отличная работа. Завтра новый день.",
  "Твою аккуратность видно — и сегодня тоже.",
  "Всё сделано, ничего не забыто. Отдых!",
  "Сегодня ты снова превратил комнаты в уютные места.",
  "Превосходная работа. Теперь: ноги вверх.",
  "День удался — благодаря тебе.",
  "Всё в порядке. Наслаждайся вечером.",
  "Надёжно, как всегда. Хорошего вечера!",
  "Твоя работа важна. Сегодня особенно.",
  "Готово! Остаток дня — твой.",
  "Сделано всё, что нужно было — и хорошо.",
  "Хороший день заканчивается хорошим чувством.",
  "Ты можешь гордиться сегодняшним днём.",
  "Всё завершено. Время для приятного.",
  "Работа с душой — сегодня снова доказано.",
  "Отдыхай. Ты это заслужил.",
  "Всё на своих местах. Отдых!",
  "Сегодня всё получилось — потому что ты был здесь.",
  "Хорошая работа оставляет след. Твой видно.",
  "Смена окончена, всё записано, всё хорошо.",
  "Вечер теперь принадлежит тебе и твоим близким.",
  "Всё сделано. Спокойная совесть в комплекте.",
  "Сильный старт, сильный финиш.",
  "Твоё спокойствие и аккуратность: сегодня снова на вес золота.",
  "Отдых! Завтра продолжим с новыми силами.",
  "Всё готово — и в твоём темпе.",
];

const SAETZE: Record<Lang, string[]> = { de: SCHLUSS_SAETZE, en: SAETZE_EN, pl: SAETZE_PL, ru: SAETZE_RU };

const BAG_KEY = "schifta:schluss-bag";
const LAST_KEY = "schifta:schluss-last";

/** Nächster Abschluss-Satz ohne direkte Wiederholung (Shuffle-Bag). */
export function naechsterSchlussSatz(lang?: Lang): string {
  const saetze = SAETZE[lang ?? readLang()] ?? SCHLUSS_SAETZE;
  let bag: number[] = [];
  let last = -1;
  try {
    const raw = window.localStorage.getItem(BAG_KEY);
    if (raw) bag = (JSON.parse(raw) as number[]).filter((n) => Number.isInteger(n) && n >= 0 && n < SCHLUSS_SAETZE.length);
    last = Number(window.localStorage.getItem(LAST_KEY) ?? -1);
  } catch {
    bag = [];
  }
  if (bag.length === 0) {
    bag = SCHLUSS_SAETZE.map((_, i) => i);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
    if (bag[0] === last && bag.length > 1) {
      [bag[0], bag[1]] = [bag[1], bag[0]];
    }
  }
  const next = bag.shift()!;
  try {
    window.localStorage.setItem(BAG_KEY, JSON.stringify(bag));
    window.localStorage.setItem(LAST_KEY, String(next));
  } catch {
    /* ohne Storage kommt der Satz einfach aus dem vollen Pool */
  }
  return saetze[next] ?? SCHLUSS_SAETZE[next];
}
