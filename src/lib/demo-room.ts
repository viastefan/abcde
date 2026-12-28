/**
 * Jeder Besucher probiert in einem eigenen Raum: dieselbe Beispiel-Firma, aber
 * getrennte Konten. Die Adresse trägt den Raum: demo-admin.c@beispiel.de.
 * Ohne Raum ist es der gemeinsame Beispiel-Zugang (z. B. für den App Store).
 */
export const DEMO_ROOMS = "abcdefghijkl".split("");

export const demoAccounts = (room = "") => {
  const mail = (n: string) => `demo-${n}${room ? `.${room}` : ""}@beispiel.de`;
  return { admin: mail("admin"), worker: mail("kerstin"), marco: mail("marco"), lena: mail("lena"), free: mail("frei"), pointer: `tmax/demo/pointer${room ? `-${room}` : ""}.json` };
};

const MAIL = /^demo-[a-z]+(?:\.([a-z]))?@beispiel\.de$/;
export const demoRoomOf = (email: string) => MAIL.exec(email.trim().toLowerCase())?.[1] || "";

/** Beispiel-Konto (jeder Raum und der gemeinsame Zugang). */
export const isDemoMail = (email: string) => MAIL.test(email.trim().toLowerCase());

/** Seite des Marktplatzes: "" = echt, "demo" = gemeinsam, "demo-c" = Raum c. Seiten sehen einander nie. */
export const marketSide = (email: string, demo: boolean) => (demo ? (demoRoomOf(email) ? `demo-${demoRoomOf(email)}` : "demo") : "");
export const sideOf = (demo?: boolean | string) => (demo === true ? "demo" : demo || "");
