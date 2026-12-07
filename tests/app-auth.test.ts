import { createHash } from "node:crypto";
import { beforeEach, afterEach, expect, it, vi } from "vitest";
import { decode } from "next-auth/jwt";
const mocks = vi.hoisted(() => ({ change: vi.fn() }));
vi.mock("@/lib/widget", () => ({ changeWidget: mocks.change }));
import { exchangeHandoff, handoffCode } from "@/lib/app-auth";
import { POST } from "@/app/api/app/session/route";

const verifier = "v".repeat(64);
const challenge = createHash("sha256").update(verifier).digest("base64url");
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("GOOGLE_CLIENT_ID", "id");
  vi.stubEnv("GOOGLE_CLIENT_SECRET", "secret");
  vi.stubEnv("NEXTAUTH_SECRET", "test-secret-test-secret-test-secret");
  vi.stubEnv("NEXTAUTH_URL", "https://app.test");
  vi.stubEnv("ALLOWED_EMAILS", "me@example.com");
});
afterEach(() => vi.unstubAllEnvs());
const post = (body: unknown) =>
  POST(
    new Request("https://app.test/api/app/session", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

it("exchanges a handoff code only with the matching verifier", async () => {
  const code = await handoffCode("me@example.com", challenge);
  expect(await exchangeHandoff(code, "w".repeat(64))).toBeNull();
  const session = await exchangeHandoff(code, verifier);
  expect(session?.name).toBe("__Secure-next-auth.session-token");
  const token = await decode({
    token: session!.value,
    secret: process.env.NEXTAUTH_SECRET!,
  });
  expect(token).toMatchObject({ email: "me@example.com", verified: true });
});
it("never accepts a handoff code as a session", async () => {
  const code = await handoffCode("me@example.com", challenge);
  await expect(
    decode({ token: code, secret: process.env.NEXTAUTH_SECRET! }),
  ).rejects.toThrow();
});
it("refuses other accounts and malformed input", async () => {
  await expect(handoffCode("other@example.com", challenge)).rejects.toThrow();
  await expect(handoffCode("me@example.com", "short")).rejects.toThrow();
  const code = await handoffCode("me@example.com", challenge);
  vi.stubEnv("ALLOWED_EMAILS", "someone@example.com");
  expect(await exchangeHandoff(code, verifier)).toBeNull();
  expect(await exchangeHandoff("garbage", verifier)).toBeNull();
});
it("pairs the widget only when asked", async () => {
  const code = await handoffCode("me@example.com", challenge);
  mocks.change.mockResolvedValue({ token: "ws_x" });
  const plain = await post({ code, verifier });
  expect(plain.status).toBe(200);
  expect((await plain.json()).widgetToken).toBeNull();
  expect(mocks.change).not.toHaveBeenCalled();
  const paired = await (await post({ code, verifier, widget: true })).json();
  expect(paired.widgetToken).toBe("ws_x");
  expect((await post({ code, verifier: "x".repeat(64) })).status).toBe(401);
});
