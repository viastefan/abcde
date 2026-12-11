import { redirect } from "next/navigation";

/** Die frühere KI-Seite ist jetzt die Konnektoren-Seite (Stefan,
    15:01 Uhr) — /ki führt sauber dorthin. */
export default function KiRedirect() {
  redirect("/konnektoren");
}
