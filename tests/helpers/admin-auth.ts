import type { Page } from "@playwright/test";
import { readFileSync } from "node:fs";

export interface MockAdminSessionOptions {
  email?: string;
  addProxyCookie?: boolean;
  abortSupabase?: boolean;
  mockPresence?: boolean;
}

function getSupabaseCookieName(): string {
  const publicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    ?? readFileSync(".env.local", "utf8").match(/^NEXT_PUBLIC_SUPABASE_URL=(.*)$/m)?.[1]?.trim().replace(/^["']|["']$/g, "");
  if (!publicUrl) {
    throw new Error("브라우저 관리자 테스트에 NEXT_PUBLIC_SUPABASE_URL이 필요합니다.");
  }
  return `sb-${new URL(publicUrl).hostname.split(".")[0]}-auth-token`;
}

/**
 * Installs a client-side Supabase session double and local proxy marker cookie
 * without sending fabricated credentials to Supabase.
 */
export async function mockAdminSession(page: Page, options: MockAdminSessionOptions = {}): Promise<void> {
  const {
    email = "ux-test@example.invalid",
    addProxyCookie = true,
    abortSupabase = true,
    mockPresence = true,
  } = options;

  const cookieName = getSupabaseCookieName();
  await page.addInitScript(({ name, userEmail }) => {
    const session = {
      access_token: "test-only-access-token",
      refresh_token: "test-only-refresh-token",
      token_type: "bearer",
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      expires_in: 3600,
      user: {
        id: "00000000-0000-4000-8000-000000000001",
        email: userEmail,
        app_metadata: {},
        user_metadata: {},
      },
    };
    const value = `${name}=base64-${btoa(JSON.stringify(session)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")}`;
    const cookie = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
    Object.defineProperty(document, "cookie", {
      configurable: true,
      get: () => [cookie.get?.call(document), value].filter(Boolean).join("; "),
      set: (next: string) => {
        if (!next.startsWith(name)) cookie.set?.call(document, next);
      },
    });
    localStorage.setItem("born2smile-admin", "1");
  }, { name: cookieName, userEmail: email });

  if (addProxyCookie) {
    await page.context().addCookies([{ name: "sb-ui-test-auth-token", value: "test-marker", domain: "localhost", path: "/" }]);
  }
  if (abortSupabase) {
    await page.route("**/*.supabase.co/**", (route) => route.abort());
  }
  if (mockPresence) {
    await page.route("**/api/admin-presence", (route) => route.fulfill({ status: 204 }));
  }
}
