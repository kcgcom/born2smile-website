import type { ErrorEvent } from "@sentry/nextjs";

const sentryEnvironment = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "development";

function scrubErrorEvent(event: ErrorEvent) {
  delete event.user;
  delete event.breadcrumbs;

  if (event.request) {
    event.request = { method: event.request.method };
  }

  return event;
}

function parseSampleRate(value: string | undefined): number {
  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    return 0;
  }

  return parsed;
}

export function getClientSentryOptions() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

  return {
    dsn,
    enabled: Boolean(dsn),
    environment: sentryEnvironment,
    tracesSampleRate: parseSampleRate(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    ),
    sendDefaultPii: false,
    beforeSend: scrubErrorEvent,
  };
}

export function getServerSentryOptions() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

  return {
    dsn,
    enabled: Boolean(dsn),
    environment: sentryEnvironment,
    tracesSampleRate: parseSampleRate(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    ),
    sendDefaultPii: false,
    beforeSend: scrubErrorEvent,
  };
}
