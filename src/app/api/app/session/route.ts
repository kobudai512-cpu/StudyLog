import { exchangeHandoff } from "@/lib/app-auth";
import { changeWidget } from "@/lib/widget";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
/** Called by the Android app (not a browser) to finish the Custom Tab sign-in. */
export async function POST(request: Request) {
  let body: { code?: unknown; verifier?: unknown; widget?: unknown };
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request" }, 400);
  }
  let session: Awaited<ReturnType<typeof exchangeHandoff>>;
  try {
    session = await exchangeHandoff(body.code, body.verifier);
  } catch {
    return json({ error: "Unavailable" }, 503);
  }
  if (!session) return json({ error: "Invalid code" }, 401);
  let widgetToken: string | undefined;
  if (body.widget === true) {
    // Pairing the widget on sign-in is best-effort: the app works without it.
    try {
      widgetToken = (await changeWidget(true)).token;
    } catch {}
  }
  return json({ session, widgetToken: widgetToken ?? null });
}
