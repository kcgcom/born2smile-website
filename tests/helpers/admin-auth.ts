import type { Page } from "@playwright/test";
import { ADMIN_SESSION_COOKIE_NAME } from "../../lib/admin-session";

export interface MockAdminSessionOptions {
  email?: string;
  addProxyCookie?: boolean;
  abortSupabase?: boolean;
  mockPresence?: boolean;
}

/**
 * Installs a client-side admin marker and proxy session cookie double
 * for Playwright UI tests where /api/admin/auth-check is mocked via page.route().
 */
export async function mockAdminSession(page: Page, options: MockAdminSessionOptions = {}): Promise<void> {
  const {
    addProxyCookie = true,
    abortSupabase = true,
    mockPresence = true,
  } = options;

  await page.addInitScript(() => {
    localStorage.setItem("born2smile-admin", "1");
  });

  if (addProxyCookie) {
    await page.context().addCookies([
      { name: ADMIN_SESSION_COOKIE_NAME, value: "test-marker", domain: "localhost", path: "/" },
    ]);
  }
  if (abortSupabase) {
    await page.route("**/*.supabase.co/**", (route) => route.abort());
  }
  if (mockPresence) {
    await page.route("**/api/admin-presence", (route) => route.fulfill({ status: 204 }));
  }
}
