import { validWidgetToken, widgetSummary } from "@/lib/widget";
import { synchronize, SyncError } from "@/lib/sync";
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;
const json = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: {
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
export async function GET(request: Request) {
  const token =
    request.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  try {
    if (!(await validWidgetToken(token)))
      return json({ error: "連携キーが無効です。" }, 401);
    // Manual widget refresh reads Notion now; within the 30s limit it falls back to the cache.
    const refresh = new URL(request.url).searchParams.get("refresh") === "1";
    let study;
    try {
      study = await synchronize(refresh);
    } catch (error) {
      if (!(refresh && error instanceof SyncError && error.status === 429))
        throw error;
      study = await synchronize(false);
    }
    if (!(await validWidgetToken(token)))
      return json({ error: "連携が解除されました。" }, 401);
    return json(widgetSummary(study));
  } catch {
    return json({ error: "更新できませんでした。" }, 503);
  }
}
