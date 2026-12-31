import type { Metadata } from "next";
import { Buehne, Karten, Kopf, Seite, Teil } from "@/components/neu/Seite";
import PruefenForm from "./PruefenForm";

export const metadata: Metadata = {
  title: "PDF prüfen – Stundello",
  description: "Prüfnummer einer PDF aus Stundello eingeben und sehen, ob die Datei echt und unverändert ist.",
  alternates: { canonical: "/pruefen" },
};

/** PDF prüfen im neuen Stil (31.12.2026): das Formular liegt auf der Bühne, darunter steht, was geprüft wird und was nicht. */
export default function Page() {
  return (
    <Seite ohneFacher>
      <Kopf h1="PDF prüfen." satz="Jede PDF aus Stundello trägt unten eine Nummer. Hier siehst du, ob sie aus Stundello stammt und ob die Datei seitdem unverändert ist.">
        <Buehne bild="morgen"><PruefenForm /></Buehne>
      </Kopf>
      <Teil h="Was geprüft wird." hell="Und was nicht." grau>
        <Karten karten={[
          { z: "formular", h: "Die Nummer", p: "Zwölf Zeichen unten auf der PDF. Stundello weiß, wann sie erzeugt wurde und wie viele Seiten sie hat." },
          { z: "freigabe", h: "Die Datei", p: "Wählst du sie dazu aus, siehst du, ob seitdem etwas verändert wurde. Sie bleibt auf deinem Gerät." },
          { z: "schloss", h: "Nicht der Inhalt", p: "Zeiten und Angaben trägt die jeweilige Firma ein. Das Ergebnis ist keine Beglaubigung." },
        ]} />
      </Teil>
    </Seite>
  );
}
