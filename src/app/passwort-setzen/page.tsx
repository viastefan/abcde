import { redirect } from "next/navigation";

/**
 * Die Passwort-Seite ist Geschichte: Die Anmeldung läuft passwortlos
 * per E-Mail-Code. Wer hier (alte Links/Lesezeichen) landet, geht
 * einfach in die App.
 */
export default function PasswortSetzenPage() {
  redirect("/app");
}
