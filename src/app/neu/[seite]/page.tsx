import { notFound, redirect } from "next/navigation";

/** Die Entwürfe sind seit 31.12.2026 die echten Seiten: /neu/preise führt zu /preise. */
export default async function Neu({ params }: { params: Promise<{ seite: string }> }) {
  const { seite } = await params;
  if (!/^[a-z-]+$/.test(seite)) notFound();
  redirect(`/${seite}`);
}
