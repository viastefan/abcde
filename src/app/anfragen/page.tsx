import type { Metadata } from "next";
import Anfragen from "@/components/Anfragen";
import { currentUser } from "@/lib/session";
import { istTeam } from "@/lib/team";

export const metadata: Metadata = {
  title: "Anfragen",
  robots: { index: false, follow: false },
  manifest: "/anfragen/manifest.webmanifest",
  appleWebApp: { capable: true, statusBarStyle: "default", title: "Anfragen" },
};

/** Nur fürs Stundello-Team: Anfragen und Support lesen, beantworten, Push einschalten. Alle anderen sehen nur die Anmeldung. */
export default async function AnfragenPage() {
  const user = await currentUser();
  return <Anfragen drin={Boolean(user && !user.demo && istTeam(user.email))} />;
}
