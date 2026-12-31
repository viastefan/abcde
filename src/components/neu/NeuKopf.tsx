import SiteNav from "@/components/SiteNav";
import Leiste from "./Leiste";
import s from "./kopf.module.css";

/** Kopf der neuen Startseite: genau das Menü der alten Website, auch das Ausfahren am Handy (Stefan, 30.12.2026). Neu ist nur das einfarbige Logo; das Schild „Neu im DACH-Raum" ist wieder raus (Stefan, 30.12.2026, 19 Uhr). Am Handy ist es genau die Kopfzeile der Unterseiten. */
export default function NeuKopf({ start }: { start?: boolean }) {
  return (
    <div className={`${s.kopf} site-scope`} data-neu-kopf data-oben data-start={start || undefined}>
      <Leiste />
      <SiteNav neu />
    </div>
  );
}
