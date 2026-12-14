import AuthForm from "@/components/AuthForm";
import { isInviteToken } from "@/lib/invites";
import { oauthEnabled, oauthNoticeFor } from "@/lib/oauth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; invite?: string; id?: string; fehler?: string }>;
}) {
  const { oauth, invite, id, fehler } = await searchParams;
  return (
    <AuthForm
      mode="login"
      oauth={{ google: oauthEnabled("google"), apple: oauthEnabled("apple") }}
      oauthNotice={
        fehler === "link-ungueltig"
          ? "Dieser Anmelde-Link ist abgelaufen oder wurde schon benutzt — fordere einfach einen neuen Code an."
          : oauthNoticeFor(oauth)
      }
      inviteToken={isInviteToken(invite) ? invite : undefined}
      initialIdentifier={id ? id.slice(0, 120) : undefined}
    />
  );
}
