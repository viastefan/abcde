import { redirect } from "next/navigation";
import { findUser } from "@/lib/auth";
import { currentUser } from "@/lib/session";
import SetPasswordForm from "@/components/SetPasswordForm";

export default async function SetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const me = await findUser(user.email);
  // Nur wer einen offenen vorläufigen Zugang hat, gehört hierher.
  if (!me?.mustSetPassword) redirect("/app");
  const { next } = await searchParams;
  return <SetPasswordForm next={next && next.startsWith("/") ? next : undefined} />;
}
