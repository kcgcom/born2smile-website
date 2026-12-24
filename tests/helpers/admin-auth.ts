import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Page } from "@playwright/test";
import { ADMIN_SESSION_COOKIE_NAME, createAdminSessionToken } from "../../lib/admin-session";

export interface MockAdminSessionOptions {
  email?: string;
  addProxyCookie?: boolean;
  abortSupabase?: boolean;
  mockPresence?: boolean;
}

function readLocalEnvValue(key: string): string | undefined {
  const fromProcess = process.env[key]?.trim();
  if (fromProcess) return fromProcess;

  const envPath = resolve(process.cwd(), ".env.local");
  if (!existsSync(envPath)) return undefined;

  const content = readFileSync(envPath, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIndex = trimmed.indexOf("=");
    if (eqIndex <= 0) continue;
    if (trimmed.slice(0, eqIndex).trim() !== key) continue;
    const raw = trimmed.slice(eqIndex + 1).trim();
    if ((raw.startsWith('"') && raw.endsWith('"')) || (raw.startsWith("'") && raw.endsWith("'"))) {
      return raw.slice(1, -1).trim() || undefined;
    }
    return raw || undefined;
  }
  return undefined;
}

function buildTestSessionCookieValue(preferredEmail?: string): string {
  const secret = readLocalEnvValue("ADMIN_SESSION_SECRET");
  const configuredEmails = (readLocalEnvValue("ADMIN_EMAILS") ?? "")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

  if (secret && secret.length >= 16 && configuredEmails.length > 0) {
    const normalizedPreferred = preferredEmail?.trim().toLowerCase();
    const email = normalizedPreferred && configuredEmails.includes(normalizedPreferred)
      ? normalizedPreferred
      : configuredEmails[0];
    return createAdminSessionToken({ email, mode: "short", secret }).token;
  }

  return "test-marker";
}

/**
 * Installs a client-side admin marker and signed HttpOnly session cookie
 * for Playwright UI tests where /api/admin/* is mocked via page.route().
 */
export async function mockAdminSession(page: Page, options: MockAdminSessionOptions = {}): Promise<void> {
  const {
    email,
    addProxyCookie = true,
    abortSupabase = true,
    mockPresence = true,
  } = options;

  await page.addInitScript(() => {
    localStorage.setItem("born2smile-admin", "1");
  });

  if (addProxyCookie) {
    const cookieValue = buildTestSessionCookieValue(email);
    await page.context().addCookies([
      { name: ADMIN_SESSION_COOKIE_NAME, value: cookieValue, domain: "localhost", path: "/" },
    ]);
  }
  if (abortSupabase) {
    await page.route("**/*.supabase.co/**", (route) => route.abort());
  }
  if (mockPresence) {
    await page.route("**/api/admin-presence", (route) => route.fulfill({ status: 204 }));
  }
}
