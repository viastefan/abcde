import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import NeuUnter from "@/components/neu/NeuUnter";
import { UNTER, type UnterName } from "@/components/neu/unterseiten";

/** Unterseiten im Stil der neuen Startseite (Entwurf, 30.12.2026). Die bisherigen Unterseiten bleiben unter ihren Adressen, hierher führt noch kein Link. */
export const metadata: Metadata = { title: "Stundello (Unterseite, Entwurf)", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic"; // die Sprache kommt aus dem Cookie

export default async function Seite({ params }: { params: Promise<{ seite: string }> }) {
  const { seite } = await params;
  if (seite === "login") redirect("/login"); // seit 31.12.2026 die echte Anmeldung
  if (!UNTER.includes(seite as UnterName)) notFound();
  return <NeuUnter name={seite as UnterName} />;
}
