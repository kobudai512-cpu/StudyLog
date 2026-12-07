"use client";

import { useEffect } from "react";
import { signIn } from "next-auth/react";

type Props = { state: "invalid" } | { state: "sign-in"; callbackUrl: string };

export default function AppSignIn(props: Props) {
  useEffect(() => {
    if (props.state === "sign-in")
      void signIn("google", { callbackUrl: props.callbackUrl });
  }, [props]);
  return (
    <main
      style={{
        minHeight: "100dvh",
        display: "grid",
        placeContent: "center",
        gap: 16,
        textAlign: "center",
      }}
    >
      <p>
        {props.state === "invalid"
          ? "Sign in again from the app."
          : "Taking you to Google…"}
      </p>
    </main>
  );
}
