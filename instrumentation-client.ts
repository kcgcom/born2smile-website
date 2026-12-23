import * as Sentry from "@sentry/nextjs";
import {
  ensurePostHogInitialized,
  hasPostHogConfig,
  shouldBlockAnalytics,
} from "@/lib/posthog-client";
import { getClientSentryOptions } from "@/sentry-options";

Sentry.init(getClientSentryOptions());

if (typeof window !== "undefined" && hasPostHogConfig() && !shouldBlockAnalytics()) {
  const initPostHog = () => {
    void ensurePostHogInitialized();
  };

  if ("requestIdleCallback" in window) {
    window.requestIdleCallback(initPostHog, { timeout: 1500 });
  } else {
    setTimeout(initPostHog, 400);
  }
}

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
