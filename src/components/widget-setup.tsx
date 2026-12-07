"use client";
import { useSessionRenewal } from "./use-session-renewal";
import { useRef, useState } from "react";
import Link from "next/link";
import { signIn } from "next-auth/react";

export default function WidgetSetup({
  authenticated,
  initialEnabled,
}: {
  authenticated: boolean;
  initialEnabled: boolean | null;
}) {
  useSessionRenewal(authenticated);
  const [enabled, setEnabled] = useState<boolean | null>(initialEnabled);
  const [token, setToken] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  async function request(method = "GET") {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/widget/settings", {
        method,
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Something went wrong.");
      setEnabled(data.enabled);
      setToken(data.token || "");
      if (method === "DELETE")
        setMessage(
          "Disconnected. The widget clears its saved numbers on its next update.",
        );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Could not connect.");
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <main className="widget-setup">
      <Link href="/" className="widget-back">
        ← Back to Study Log
      </Link>
      <header>
        <h1>Phone widget</h1>
      </header>
      <div
        className="widget-preview"
        aria-label="Widget preview. Not your real study data."
      >
        <span className="widget-preview-heading">
          THIS WEEK <span aria-hidden="true">↻</span>
        </span>
        <strong>12h 40m</strong>
        <span>/ 15h</span>
        <span>TODAY 1h 20m</span>
        <div className="widget-preview-track">
          <i />
        </div>
      </div>
      <section>
        <h2>1. Install the Android app</h2>
        <p>
          Works on Android 12 or later. To update, install over the existing
          app. Download it in Chrome and open the APK to install. The first
          time, allow Chrome to install apps.
        </p>
        <a
          className="widget-primary"
          href="/downloads/winkle-study.apk"
          download
        >
          Download the Android app
        </a>
        <p className="widget-note">
          Version 2.0.0 · distributed only from this site.
        </p>
      </section>
      <section>
        <h2>Use this app for the home screen icon</h2>
        <p>
          After installing, put &quot;Winkle Study&quot; from the app list on
          your home screen. Tapping it opens the site in its own app window.
        </p>
        <p>
          It uses a monochrome Android icon. Long-press the icon to open the
          widget settings (ウィジェット設定). Updating keeps your existing key.
        </p>
      </section>
      <section>
        <h2>2. Connect it to your study log</h2>
        <p>
          Signing in from the app connects it automatically. To connect by hand,
          create a key, long-press the app icon, open the widget settings
          (ウィジェット設定) and paste it in. Only this week&apos;s study time
          and goal are shared, never your records or Notion credentials.
        </p>
        {!authenticated ? (
          <button
            className="widget-primary"
            onClick={() => signIn("google", { callbackUrl: "/widget" })}
          >
            Sign in to connect
          </button>
        ) : (
          <>
            <p>
              {enabled === null
                ? "Checking connection"
                : enabled
                  ? "Your key is active. Making a new one turns off the old one."
                  : "No device is connected."}
            </p>
            <div className="widget-actions">
              <button
                className="widget-primary"
                disabled={busy}
                onClick={() =>
                  request(enabled ? "POST" : enabled === null ? "GET" : "POST")
                }
              >
                {busy
                  ? "Working…"
                  : enabled === null
                    ? "Reload"
                    : enabled
                      ? "Make a new key"
                      : "Create a key"}
              </button>
              {enabled && (
                <button disabled={busy} onClick={() => request("DELETE")}>
                  Disconnect
                </button>
              )}
            </div>
            {token && (
              <div className="widget-key">
                <label htmlFor="widget-token">Key (shown only once)</label>
                <input
                  id="widget-token"
                  readOnly
                  value={token}
                  autoComplete="off"
                  spellCheck={false}
                  onFocus={(e) => e.currentTarget.select()}
                />
                <button
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(token);
                      setMessage("Copied. Paste it into the Android app.");
                    } catch {
                      setMessage("Select the key and copy it by hand.");
                    }
                  }}
                >
                  Copy key
                </button>
                <p>
                  Anyone with this key can read your weekly totals. Don&apos;t
                  share it.
                </p>
              </div>
            )}
          </>
        )}
        <p role="status" aria-live="polite">
          {message}
        </p>
      </section>
      <section>
        <h2>3. Add it to your home screen</h2>
        <p>
          Long-press the app icon, open the widget settings and tap
          &quot;ホーム画面にウィジェットを追加&quot; (add widget). 2×2 is the
          default and you can resize it. If an older widget is still 3×3, remove
          just the widget and add it again. You don&apos;t need to reinstall the
          app or make a new key.
        </p>
        <p>
          White on black in dark mode, black on white in light mode. It updates
          about every 15 minutes, or tap its refresh icon. If battery saving or
          the network delays an update, it shows the last numbers and time.
        </p>
        <p>
          For a monochrome home screen icon, turn on themed icons in your
          launcher. The launcher decides the final colors.
        </p>
      </section>
    </main>
  );
}
