"use client";

import Link from "next/link";
import { SbnFragen } from "./SeitenTeile";
import { useT } from "@/lib/i18n/client";
import { euro, monatspreis } from "@/lib/tarif";

/**
 * „Abrechnung & App-Zugang" (Stefan, 26.12.2026): die Leitung bucht und verwaltet im Web,
 * das Team lädt die App kostenlos. Nichts über Store-Provisionen, das ist kein Kundenthema.
 * Zahlungsarten stehen bewusst nicht hier, bis sie in Stripe festgelegt sind.
 */
type T = { h: string; p: string; ch: string; cl: string[]; th: string; tl: string[]; rech: string; netto: string; fuer: string; frei: string; fh: string; f: [string, string][] };
const TX: Record<string, T> = {
  de: {
    h: "Du buchst im Web. Dein Team lädt nur die App.", p: "Ein Vertrag für den Betrieb, eine Rechnung im Monat. Die App ist für alle kostenlos.",
    ch: "Für dich als Leitung", cl: ["Tarif auf stundello.de buchen, ändern und kündigen", "Rechnung auf deine Firma, mit ausgewiesener Mehrwertsteuer", "Kommt jemand dazu oder geht, passt sich der Preis an"],
    th: "Für dein Team", tl: ["App kostenlos laden, für iPhone und Android", "Mit Code oder Einladung beitreten, ohne Zahlungsdaten", "Läuft auch im Browser, ganz ohne Installation"],
    rech: "Stundello Plus", netto: "netto im Monat", fuer: "Beispiel: 15 Mitarbeiter", frei: "Für alle", fh: "Fragen zur Abrechnung",
    f: [["Kostet die App etwas?", "Nein. Laden und Nutzen ist für dein ganzes Team kostenlos. Bezahlt wird einmal, vom Betrieb."],
      ["Warum buche ich nicht in der App?", "Weil dein Preis von der Größe deines Teams abhängt und du eine richtige Rechnung bekommst. Beides läuft über dein Konto auf stundello.de."],
      ["Was passiert, wenn jemand neu dazukommt?", "Der Preis passt sich an und wird anteilig verrechnet. Du musst nichts melden."],
      ["Zahlen Inhaber und Büro mit?", "Nein. Inhaber, Disposition und eingeladene Kunden zählen nicht."],
      ["Kann ich ohne Tarif anfangen?", "Ja. Free ist kostenlos und läuft nicht ab. Du brauchst dafür keine Zahlungsdaten."]],
  },
  en: {
    h: "You book on the web. Your team just gets the app.", p: "One contract for the business, one invoice a month. The app is free for everyone.",
    ch: "For you as manager", cl: ["Book, change and cancel your plan on stundello.de", "Invoice to your company, with VAT shown", "When someone joins or leaves, the price adjusts"],
    th: "For your team", tl: ["Download the app for free, for iPhone and Android", "Join with a code or invitation, no payment details", "Runs in the browser too, nothing to install"],
    rech: "Stundello Plus", netto: "per month, excl. VAT", fuer: "Example: 15 employees", frei: "For everyone", fh: "Billing questions",
    f: [["Does the app cost anything?", "No. Downloading and using it is free for your whole team. The business pays once."],
      ["Why don't I book in the app?", "Because your price depends on the size of your team and you get a proper invoice. Both run through your account on stundello.de."],
      ["What happens when someone joins?", "The price adjusts and is charged pro rata. You do not need to report anything."],
      ["Do owners and office staff count?", "No. Owners, dispatch and invited clients do not count."],
      ["Can I start without a plan?", "Yes. Free costs nothing and does not expire. You need no payment details."]],
  },
  pl: {
    h: "Ty zamawiasz w sieci. Zespół tylko pobiera aplikację.", p: "Jedna umowa dla firmy, jedna faktura w miesiącu. Aplikacja jest darmowa dla wszystkich.",
    ch: "Dla kierownictwa", cl: ["Zamawiasz, zmieniasz i wypowiadasz plan na stundello.de", "Faktura na firmę, z wykazanym VAT", "Ktoś dochodzi lub odchodzi, cena się dopasowuje"],
    th: "Dla zespołu", tl: ["Aplikacja za darmo, na iPhone i Android", "Dołączasz kodem lub zaproszeniem, bez danych płatniczych", "Działa też w przeglądarce, bez instalacji"],
    rech: "Stundello Plus", netto: "netto miesięcznie", fuer: "Przykład: 15 pracowników", frei: "Dla wszystkich", fh: "Pytania o rozliczenie",
    f: [["Czy aplikacja coś kosztuje?", "Nie. Pobranie i używanie jest darmowe dla całego zespołu. Płaci raz firma."],
      ["Dlaczego nie zamawiam w aplikacji?", "Bo cena zależy od wielkości zespołu, a Ty dostajesz prawdziwą fakturę. Jedno i drugie działa przez konto na stundello.de."],
      ["Co, gdy ktoś dołącza?", "Cena się dopasowuje i jest rozliczana proporcjonalnie. Nic nie zgłaszasz."],
      ["Czy właściciel i biuro się liczą?", "Nie. Właściciel, dyspozycja i zaproszeni klienci się nie liczą."],
      ["Czy mogę zacząć bez planu?", "Tak. Free nic nie kosztuje i nie wygasa. Nie potrzebujesz danych płatniczych."]],
  },
  ru: {
    h: "Ты оформляешь на сайте. Команда просто скачивает приложение.", p: "Один договор на компанию, один счёт в месяц. Приложение бесплатно для всех.",
    ch: "Для руководителя", cl: ["Оформить, изменить и отменить тариф на stundello.de", "Счёт на твою компанию, с выделенным НДС", "Кто-то пришёл или ушёл, цена подстраивается"],
    th: "Для команды", tl: ["Приложение бесплатно, для iPhone и Android", "Вход по коду или приглашению, без платёжных данных", "Работает и в браузере, без установки"],
    rech: "Stundello Plus", netto: "в месяц без НДС", fuer: "Пример: 15 сотрудников", frei: "Для всех", fh: "Вопросы об оплате",
    f: [["Приложение платное?", "Нет. Скачать и пользоваться может вся команда бесплатно. Платит один раз компания."],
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
