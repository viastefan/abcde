import type { Metadata } from "next";
import PruefenForm from "./PruefenForm";

export const metadata: Metadata = {
  title: "PDF prüfen – Stundello",
  description: "Prüfnummer einer PDF aus Stundello eingeben und sehen, ob die Datei echt und unverändert ist.",
};

export default function Page() {
  return (
    <main style={{ minHeight: "100dvh", background: "#f7f4ee", color: "#0a132a", display: "grid", placeItems: "start center", padding: "64px 20px" }}>
      <div style={{ width: "100%", maxWidth: 520 }}>
        <h1 style={{ fontSize: 34, fontWeight: 800, letterSpacing: "-0.03em", margin: 0 }}>PDF prüfen</h1>
        <p style={{ fontSize: 16, lineHeight: 1.5, color: "#56607d", margin: "10px 0 24px" }}>
          Jede PDF aus Stundello trägt unten eine Nummer. Hier siehst du, ob sie aus Stundello stammt und ob die Datei seitdem unverändert ist.
        </p>
        <PruefenForm />
        <p style={{ fontSize: 14, lineHeight: 1.5, color: "#56607d", marginTop: 20 }}>
          Geprüft wird die Datei, nicht der Inhalt: Zeiten und Angaben trägt die jeweilige Firma ein. Das ist keine Beglaubigung.
        </p>
      </div>
    </main>
  );
}
