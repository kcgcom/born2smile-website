"use client";

import { getAnalyticsPage, getContactChannel } from "@/lib/analytics-events";
import { isInternalAnalyticsPath } from "@/lib/admin-visitor";
import {
  ensurePostHogInitialized,
  getLoadedPostHog,
  hasPostHogConfig,
} from "@/lib/posthog-client";

export type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

declare global {
  interface Window {
    gtag?: (...args: unknown[]) => void;
  }
}

export function shouldSkipCapture() {
  if (typeof window === "undefined") return true;

  try {
    return (
      isInternalAnalyticsPath(window.location.pathname) ||
      window.location.pathname.startsWith("/api") ||
      localStorage.getItem("born2smile-admin") === "1" ||
      Boolean(getLoadedPostHog()?.has_opted_out_capturing())
    );
  } catch {
    return true;
  }
}

let articleContext: (() => AnalyticsProps | null) | null = null;
let clinicStatusContext: (() => AnalyticsProps | null) | null = null;

export function registerArticleAnalytics(read: () => AnalyticsProps | null) {
  articleContext = read;
  return () => { if (articleContext === read) articleContext = null; };
}

export function registerClinicStatusAnalytics(read: () => AnalyticsProps | null) {
  clinicStatusContext = read;
  return () => { if (clinicStatusContext === read) clinicStatusContext = null; };
}

export function getAnalyticsSessionId(): string | null {
  if (!hasPostHogConfig() || shouldSkipCapture()) return null;
  try { return getLoadedPostHog()?.get_session_id() ?? null; } catch { return null; }
}

export function captureReadingEvent(event: string, properties: AnalyticsProps): boolean {
  if (!hasPostHogConfig() || shouldSkipCapture()) return false;
  const compacted = compactProperties(properties);
  const loaded = getLoadedPostHog();
  if (loaded) {
    try { return Boolean(loaded.capture(event, compacted)); } catch { return false; }
  }
  void ensurePostHogInitialized().then((ph) => {
    if (!ph || shouldSkipCapture()) return;
    try { ph.capture(event, compacted); } catch { /* Analytics must not interrupt reading tracking. */ }
  });
  return true;
}

function compactProperties(properties: AnalyticsProps) {
  return Object.fromEntries(
    Object.entries(properties).filter(([, value]) => value !== undefined)
  );
}

export function captureEvent(event: string, properties: AnalyticsProps = {}, options: { ga4?: boolean } = {}) {
  if (shouldSkipCapture()) return false;

  const page = getAnalyticsPage(window.location.pathname);
  const clinicStatusProps = clinicStatusContext?.() ?? null;
  const compacted = compactProperties({
    ...clinicStatusProps,
    ...properties,
    ...page,
    // List reactions target another post, not the current page.
    ...(properties.blog_slug ? { blog_slug: properties.blog_slug } : {}),
    contact_channel: getContactChannel(event),
  });

  let submitted = false;
  if (hasPostHogConfig()) {
    try {
      const context = properties.surface !== "list_card" && page.page_type === "blog_post"
        && (!properties.blog_slug || properties.blog_slug === page.blog_slug) ? articleContext?.() : null;
      const payload = { ...compacted, ...context };
      const loaded = getLoadedPostHog();
      if (loaded) {
        submitted = Boolean(loaded.capture(event, payload));
      } else {
        void ensurePostHogInitialized().then((ph) => {
          if (!ph || shouldSkipCapture()) return;
          try { ph.capture(event, payload); } catch { /* Analytics must not interrupt a click or a successful RPC. */ }
        });
        submitted = true;
      }
    } catch { /* Analytics must not interrupt a click or a successful RPC. */ }
  }

  if (options.ga4 !== false && typeof window.gtag === "function") {
    try { window.gtag("event", event, compacted); submitted = true; } catch { /* Optional provider. */ }
  }
  return submitted;
}
