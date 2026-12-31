import SiteNav from "@/components/SiteNav";
import s from "./kopf.module.css";

/** Kopf der neuen Startseite: genau das Menü der alten Website, auch das Ausfahren am Handy (Stefan, 30.12.2026). Neu ist nur das einfarbige Logo; das Schild „Neu im DACH-Raum" ist wieder raus (Stefan, 30.12.2026, 19 Uhr). Am Handy ist es genau die Kopfzeile der Unterseiten. */
export default function NeuKopf() {
  return (
    <div className={`${s.kopf} site-scope`} data-neu-kopf>
      <SiteNav neu />
    </div>
  );
}
