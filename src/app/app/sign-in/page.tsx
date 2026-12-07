import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { allowedEmail, authConfigured } from "@/lib/auth-policy";
import { appScheme, handoffCode, validChallenge } from "@/lib/app-auth";
import AppSignIn from "@/components/app-sign-in";
export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Sign in to the app | Winkle Study",
  referrer: "no-referrer",
  robots: { index: false, follow: false, noarchive: true },
};
/** Opened by the Android app in a Custom Tab; hands the sign-in back to the app. */
export default async function AppSignInPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const { challenge } = await searchParams;
  if (!authConfigured() || !validChallenge(challenge))
    return <AppSignIn state="invalid" />;
  const email = (await getServerSession(authOptions))?.user?.email;
  if (!allowedEmail(email))
    return (
      <AppSignIn
        state="sign-in"
        callbackUrl={`/app/sign-in?challenge=${challenge}`}
      />
    );
  const code = await handoffCode(email as string, challenge);
  // A server redirect keeps the hop inside the sign-in navigation, which Chrome
  // allows to open the app (a script-initiated jump could be blocked).
  redirect(`${appScheme}://auth?code=${encodeURIComponent(code)}`);
}
