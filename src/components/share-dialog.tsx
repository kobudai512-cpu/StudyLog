"use client";
import { useRef, useState } from "react";
import { Check, Copy, Link2, Share2, X } from "lucide-react";

type Settings = { enabled: boolean; path: string | null };
export default function ShareDialog({ demo = false }: { demo?: boolean }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const sending = useRef(false);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [origin, setOrigin] = useState("");
  async function load(method: "GET" | "POST" | "DELETE") {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      if (demo) {
        setSettings((current) =>
          method === "GET"
            ? current || { enabled: false, path: null }
            : method === "POST"
              ? { enabled: true, path: "/demo/share" }
              : { enabled: false, path: null },
        );
      } else {
        const response = await fetch("/api/share", {
          method,
          cache: "no-store",
        });
        const result = await response.json();
        if (!response.ok)
          throw new Error(result.error || "Could not load sharing settings.");
        setSettings(result);
      }
      if (method === "DELETE")
        setMessage("Sharing stopped. The old link no longer works.");
      if (method === "POST") setMessage("Read-only link created.");
    } catch (err) {
      setSettings(null);
      setError(err instanceof Error ? err.message : "Check your connection.");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const url = settings?.path ? `${origin}${settings.path}` : "";
  return (
    <>
      <button
        className="record-shortcut"
        onClick={() => {
          setOrigin(window.location.origin);
          dialog.current?.showModal();
          void load("GET");
        }}
      >
        <Share2 size={16} />
        {demo ? "Try sharing" : "Share"}
      </button>
      <dialog
        ref={dialog}
        className="record-dialog share-dialog"
        aria-labelledby="share-dialog-title"
        onCancel={(e) => {
          if (sending.current) e.preventDefault();
        }}
      >
        <div className="record-dialog-heading">
          <div>
            <h2 id="share-dialog-title">Read-only link</h2>
          </div>
          <button
            className="dialog-close"
            aria-label="Close sharing settings"
            disabled={busy}
            onClick={() => dialog.current?.close()}
          >
            <X size={20} />
          </button>
        </div>
        {demo && (
          <p className="notice">Demo only. No real study data is shared.</p>
        )}
        <div className="share-scope">
          <strong>Shared</strong>
          <p>
            Each record&apos;s date, subject, time, title, material, unit and
            memo; the subject breakdown, calendar, weekly goal, progress and
            goal memo
          </p>
          <strong>Kept private</strong>
          <p>Links to Notion</p>
        </div>
        <p className="goal-form-note">
          Anyone with the link can view without signing in, including people it
          is forwarded to. They can&apos;t change records or goals.
        </p>
        {busy && <p role="status">Loading sharing settings…</p>}
        {settings && (
          <>
            <p className="share-state">
              <span
                className={settings.enabled ? "share-dot enabled" : "share-dot"}
              />
              {settings.enabled
                ? "Shared with anyone who has the link"
                : "Sharing is off"}
            </p>
            {url && (
              <div className="share-url">
                <label htmlFor="share-url">Read-only URL</label>
                <input
                  id="share-url"
                  readOnly
                  value={url}
                  onFocus={(e) => e.target.select()}
                />
                <div className="share-url-actions">
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(url);
                        setMessage("Link copied.");
                      } catch {
                        setError("Could not copy. Select the URL and copy it.");
                      }
                    }}
                  >
                    <Copy size={15} />
                    Copy link
                  </button>
                  <a href={settings.path!} target="_blank" rel="noreferrer">
                    <Link2 size={15} />
                    Preview ↗
                  </a>
                </div>
              </div>
            )}
            {settings.enabled && !url && (
              <p className="notice">
                The current link can&apos;t be shown. Make a new link or stop
                sharing.
              </p>
            )}
            <div className="share-manage">
              <button
                className={settings.enabled ? "refresh-button" : "primary"}
                disabled={busy}
                onClick={() => void load("POST")}
              >
                {settings.enabled ? "Make a new link" : "Create read-only link"}
              </button>
              {settings.enabled && (
                <button
                  className="share-stop"
                  disabled={busy}
                  onClick={() => void load("DELETE")}
                >
                  Stop sharing
                </button>
              )}
            </div>
            {settings.enabled && (
              <p className="goal-form-note">
                A new link replaces the old one. The shared page updates on its
                own.
              </p>
            )}
          </>
        )}
        {error && (
          <div className="notice error" role="alert">
            {error}
            <button
              className="refresh-button"
              disabled={busy}
              onClick={() => void load("GET")}
            >
              Reload settings
            </button>
          </div>
        )}
        {message && (
          <p className="share-feedback" role="status">
            <Check size={16} />
            {message}
          </p>
        )}
      </dialog>
    </>
  );
}
