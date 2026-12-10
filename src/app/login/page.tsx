import AuthForm from "@/components/AuthForm";
import { isInviteToken } from "@/lib/invites";
import { oauthEnabled, oauthNoticeFor } from "@/lib/oauth";

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ oauth?: string; invite?: string }>;
}) {
  const { oauth, invite } = await searchParams;
  return (
    <AuthForm
      mode="login"
      oauth={{ google: oauthEnabled("google"), apple: oauthEnabled("apple") }}
      oauthNotice={oauthNoticeFor(oauth)}
      inviteToken={isInviteToken(invite) ? invite : undefined}
    />
  );
}
