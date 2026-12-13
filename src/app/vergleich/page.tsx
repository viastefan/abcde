import { permanentRedirect } from "next/navigation";

/** Alte Vergleichs-Adresse: dauerhaft auf die Preis-Seite umgeleitet. */
export default function Page() {
  permanentRedirect("/preise");
}
