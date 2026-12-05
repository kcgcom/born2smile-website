import { test as base, expect, type Page } from "@playwright/test";

export async function waitForHydration(page: Page, timeout = 15_000): Promise<void> {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      const ready = await page.evaluate(() => {
        if (!document.body) return false;
        // Skip non-Next.js responses (robots.txt, sitemap.xml, feed.xml, JSON, etc.).
        if (!document.querySelector('script[src*="/_next/static/"]')) return true;
        const selectors = ["header button", "main button", "main input", "main summary"];
        const nodes = selectors.flatMap((selector) =>
          Array.from(document.querySelectorAll(selector)).slice(0, 3),
        );
        const targets = nodes.length > 0
          ? nodes
          : Array.from(document.querySelectorAll("main a")).slice(0, 3);
        if (targets.length === 0) return true;
        return targets.every((node) =>
          Object.keys(node).some((key) => key.startsWith("__reactProps$")),
        );
      });
      if (ready) return;
    } catch {
      // Ignore transient execution context resets during redirects or immediate navigations.
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
  }
}

export const test = base.extend({
  page: async ({ page, javaScriptEnabled }, runTest) => {
    if (javaScriptEnabled === false) {
      await runTest(page);
      return;
    }

    const originalGoto = page.goto.bind(page);
    const originalReload = page.reload.bind(page);

    page.goto = (async (...args: Parameters<Page["goto"]>) => {
      const response = await originalGoto(...args);
      await waitForHydration(page);
      return response;
    }) as Page["goto"];

    page.reload = (async (...args: Parameters<Page["reload"]>) => {
      const response = await originalReload(...args);
      await waitForHydration(page);
      return response;
    }) as Page["reload"];

    await runTest(page);
  },
});

export { expect };
export type { Locator, Page } from "@playwright/test";
