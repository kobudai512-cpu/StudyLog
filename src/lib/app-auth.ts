import { createHash } from "node:crypto";
import { decode, encode } from "next-auth/jwt";
import { allowedEmail, authConfigured } from "./auth-policy";

/**
 * Sign-in handoff for the Android app.
 *
 * Google refuses OAuth inside WebViews, so the app signs in through a Custom
 * Tab. /app/sign-in returns a short-lived encrypted code to the app's custom
 * scheme. The code is bound to a PKCE-style challenge, so only the app that
 * started the sign-in (and holds the verifier) can exchange it for a session.
 */
const handoffSeconds = 5 * 60;
const sessionSeconds = 365 * 24 * 60 * 60;
const challengePattern = /^[A-Za-z0-9_-]{43}$/;
const verifierPattern = /^[A-Za-z0-9_-]{43,128}$/;
export const appScheme = "winkle-study";
// A separate key derivation keeps handoff codes from ever being valid sessions.
const handoffSalt = "winkle-study-app-handoff";

export const validChallenge = (value: unknown): value is string =>
  typeof value === "string" && challengePattern.test(value);

const challengeOf = (verifier: string) =>
  createHash("sha256").update(verifier).digest("base64url");

function secret() {
  const value = process.env.NEXTAUTH_SECRET;
  if (!value || !authConfigured()) throw new Error("Auth is not configured");
  return value;
}

export async function handoffCode(email: string, challenge: string) {
  if (!allowedEmail(email) || !validChallenge(challenge))
    throw new Error("Invalid handoff");
  return encode({
    token: { email, challenge, purpose: "app-handoff" },
    secret: secret(),
    salt: handoffSalt,
    maxAge: handoffSeconds,
  });
}

export function sessionCookieName() {
  const secure = (process.env.NEXTAUTH_URL ?? "").startsWith("https://");
  return `${secure ? "__Secure-" : ""}next-auth.session-token`;
}

/** Returns a NextAuth session token for a valid code + verifier, or null. */
export async function exchangeHandoff(code: unknown, verifier: unknown) {
  if (
    typeof code !== "string" ||
    code.length > 4000 ||
    typeof verifier !== "string" ||
    !verifierPattern.test(verifier)
  )
    return null;
  const key = secret();
  let token: Awaited<ReturnType<typeof decode>>;
  try {
    token = await decode({ token: code, secret: key, salt: handoffSalt });
  } catch {
    return null;
  }
  if (
    !token ||
    token.purpose !== "app-handoff" ||
    token.challenge !== challengeOf(verifier) ||
    !allowedEmail(token.email)
  )
    return null;
  const session = await encode({
    token: { email: token.email, sub: token.email as string, verified: true },
    secret: key,
    maxAge: sessionSeconds,
  });
  return {
    name: sessionCookieName(),
    value: session,
    maxAge: sessionSeconds,
  };
}
