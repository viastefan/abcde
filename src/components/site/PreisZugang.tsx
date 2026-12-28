"use client";

import Link from "next/link";
import { SbnFragen } from "./SeitenTeile";
import { useT } from "@/lib/i18n/client";
import { euro, monatspreis } from "@/lib/tarif";

/**
 * „Abrechnung & App-Zugang" (Stefan, 26.12.2026): die Leitung bucht und verwaltet im Web,
 * das Team nutzt die App kostenlos im Browser. Vom Laden erst schreiben, wenn sie in den Stores steht (28.12.2026). Nichts über Store-Provisionen, das ist kein Kundenthema.
 * Zahlungsarten stehen bewusst nicht hier, bis sie in Stripe festgelegt sind.
 */
type T = { h: string; p: string; ch: string; cl: string[]; th: string; tl: string[]; rech: string; netto: string; fuer: string; frei: string; fh: string; f: [string, string][] };
const TX: Record<string, T> = {
  de: {
    h: "Du buchst im Web. Dein Team legt einfach los.", p: "Ein Vertrag für den Betrieb, eine Rechnung im Monat. Die App ist für alle kostenlos.",
    ch: "Für dich als Leitung", cl: ["Tarif auf stundello.de buchen, ändern und kündigen", "Rechnung auf deine Firma, mit ausgewiesener Mehrwertsteuer", "Kommt jemand dazu oder geht, passt sich der Preis an"],
    th: "Für dein Team", tl: ["Kostenlos im Browser öffnen, auf iPhone und Android", "Mit Code oder Einladung beitreten, ohne Zahlungsdaten", "Auf den Startbildschirm legen, dann startet es wie eine App"],
    rech: "Stundello Plus", netto: "netto im Monat", fuer: "Beispiel: 15 Mitarbeiter", frei: "Für alle", fh: "Fragen zur Abrechnung",
    f: [["Kostet die App etwas?", "Nein. Dein ganzes Team nutzt sie kostenlos, bezahlt wird einmal, vom Betrieb. Stundello läuft im Browser, die Apps für App Store und Google Play folgen."],
      ["Warum buche ich nicht in der App?", "Weil dein Preis von der Größe deines Teams abhängt und du eine richtige Rechnung bekommst. Beides läuft über dein Konto auf stundello.de."],
      ["Was passiert, wenn jemand neu dazukommt?", "Der Preis passt sich an und wird anteilig verrechnet. Du musst nichts melden."],
      ["Zahlen Inhaber und Büro mit?", "Nein. Inhaber, Disposition und eingeladene Kunden zählen nicht."],
      ["Kann ich ohne Tarif anfangen?", "Ja. Free ist kostenlos und läuft nicht ab. Du brauchst dafür keine Zahlungsdaten."]],
  },
  en: {
    h: "You book on the web. Your team just gets started.", p: "One contract for the business, one invoice a month. The app is free for everyone.",
    ch: "For you as manager", cl: ["Book, change and cancel your plan on stundello.de", "Invoice to your company, with VAT shown", "When someone joins or leaves, the price adjusts"],
    th: "For your team", tl: ["Open it for free in the browser, on iPhone and Android", "Join with a code or invitation, no payment details", "Add it to the home screen and it starts like an app"],
    rech: "Stundello Plus", netto: "per month, excl. VAT", fuer: "Example: 15 employees", frei: "For everyone", fh: "Billing questions",
    f: [["Does the app cost anything?", "No. Your whole team uses it for free, the business pays once. Stundello runs in the browser, the App Store and Google Play apps will follow."],
      ["Why don't I book in the app?", "Because your price depends on the size of your team and you get a proper invoice. Both run through your account on stundello.de."],
      ["What happens when someone joins?", "The price adjusts and is charged pro rata. You do not need to report anything."],
      ["Do owners and office staff count?", "No. Owners, dispatch and invited clients do not count."],
      ["Can I start without a plan?", "Yes. Free costs nothing and does not expire. You need no payment details."]],
  },
  pl: {
    h: "Ty zamawiasz w sieci. Zespół po prostu zaczyna.", p: "Jedna umowa dla firmy, jedna faktura w miesiącu. Aplikacja jest darmowa dla wszystkich.",
    ch: "Dla kierownictwa", cl: ["Zamawiasz, zmieniasz i wypowiadasz plan na stundello.de", "Faktura na firmę, z wykazanym VAT", "Ktoś dochodzi lub odchodzi, cena się dopasowuje"],
    th: "Dla zespołu", tl: ["Za darmo w przeglądarce, na iPhonie i Androidzie", "Dołączasz kodem lub zaproszeniem, bez danych płatniczych", "Dodaj do ekranu głównego, a uruchomi się jak aplikacja"],
    rech: "Stundello Plus", netto: "netto miesięcznie", fuer: "Przykład: 15 pracowników", frei: "Dla wszystkich", fh: "Pytania o rozliczenie",
    f: [["Czy aplikacja coś kosztuje?", "Nie. Cały zespół używa jej za darmo, płaci raz firma. Stundello działa w przeglądarce, aplikacje w App Store i Google Play pojawią się później."],
      ["Dlaczego nie zamawiam w aplikacji?", "Bo cena zależy od wielkości zespołu, a Ty dostajesz prawdziwą fakturę. Jedno i drugie działa przez konto na stundello.de."],
      ["Co, gdy ktoś dołącza?", "Cena się dopasowuje i jest rozliczana proporcjonalnie. Nic nie zgłaszasz."],
      ["Czy właściciel i biuro się liczą?", "Nie. Właściciel, dyspozycja i zaproszeni klienci się nie liczą."],
      ["Czy mogę zacząć bez planu?", "Tak. Free nic nie kosztuje i nie wygasa. Nie potrzebujesz danych płatniczych."]],
  },
  ru: {
    h: "Ты оформляешь на сайте. Команда просто начинает работать.", p: "Один договор на компанию, один счёт в месяц. Приложение бесплатно для всех.",
    ch: "Для руководителя", cl: ["Оформить, изменить и отменить тариф на stundello.de", "Счёт на твою компанию, с выделенным НДС", "Кто-то пришёл или ушёл, цена подстраивается"],
    th: "Для команды", tl: ["Бесплатно в браузере, на iPhone и Android", "Вход по коду или приглашению, без платёжных данных", "Добавь на главный экран, и запускается как приложение"],
    rech: "Stundello Plus", netto: "в месяц без НДС", fuer: "Пример: 15 сотрудников", frei: "Для всех", fh: "Вопросы об оплате",
    f: [["Приложение платное?", "Нет. Вся команда пользуется бесплатно, платит один раз компания. Stundello работает в браузере, приложения для App Store и Google Play появятся позже."],
      ["Почему не оформить в приложении?", "Потому что цена зависит от размера команды, а ты получаешь настоящий счёт. И то и другое идёт через аккаунт на stundello.de."],
      ["Что, если придёт новый сотрудник?", "Цена подстроится и пересчитается пропорционально. Сообщать ничего не нужно."],
      ["Владельцы и офис считаются?", "Нет. Владельцы, диспетчеры и приглашённые клиенты не считаются."],
      ["Можно начать без тарифа?", "Да. Free бесплатный и не заканчивается. Платёжные данные не нужны."]],
  },
};
const Haken = () => <svg viewBox="0 0 16 16" aria-hidden><path d="M3 8.6l3.3 3.3L13 4.8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;

export default function PreisZugang() {
  const { lang } = useT();
  const x = TX[lang] ?? TX.de;
  return (
    <section className="pz" id="abrechnung">
      <div className="pz-kopf"><h2>{x.h}</h2><p>{x.p}</p></div>
      <div className="pz-zwei">
        <article className="pz-k ist-chef">
          <h3>{x.ch}</h3>
          <ul>{x.cl.map((l) => <li key={l}><Haken /><span>{l}</span></li>)}</ul>
          <div className="pz-g pz-rech"><b>{x.rech}</b><b>{euro(monatspreis("team", 15))}</b><span>{x.fuer}</span><span>{x.netto}</span></div>
        </article>
        <article className="pz-k ist-team">
          <h3>{x.th}</h3>
          <ul>{x.tl.map((l) => <li key={l}><Haken /><span>{l}</span></li>)}</ul>
          <div className="pz-g pz-apps">
            {["p07", "p04", "p20", "p22"].map((k) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={k} src={`/kugel/${k}.webp`} alt="" loading="lazy" />
            ))}
            <span>{x.frei}</span><b>0 €</b>
          </div>
        </article>
      </div>
      <div className="sbn pz-fragen"><SbnFragen titel={x.fh} fragen={x.f} /></div>
    </section>
  );
}
