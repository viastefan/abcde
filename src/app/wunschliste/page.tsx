import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Wunschliste from "@/components/Wunschliste";
import { currentUser } from "@/lib/session";
import { istTeam } from "@/lib/wuensche";

export const metadata: Metadata = { title: "Wunschliste", robots: { index: false, follow: false } };

/** Nur fürs Stundello-Team. Für alle anderen gibt es die Seite nicht. */
export default async function WunschlistePage() {
  const user = await currentUser();
  if (!istTeam(user?.email)) notFound();
  return <Wunschliste />;
}
