import type { ErrorEvent, EventHint } from "@sentry/nextjs";

const API_ROUTE_TRANSACTION_PATTERN = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \/api\//;

interface SupabaseLikeError {
  code?: string;
  message: string;
}

function extractSupabaseLikeError(candidate: unknown): SupabaseLikeError | null {
  if (!candidate || typeof candidate !== "object" || candidate instanceof Error) {
    return null;
  }

  const record = candidate as Record<string, unknown>;
  if (typeof record.message !== "string" || !record.message.trim()) {
    return null;
  }

  const hasCode = typeof record.code === "string";
  const hasDetails = typeof record.details === "string" || record.details === null;
  const hasHint = typeof record.hint === "string" || record.hint === null;
  if (!hasCode && !hasDetails && !hasHint) {
    return null;
  }

  const code = typeof record.code === "string" ? record.code.trim() : "";
  return {
    code: code || undefined,
    message: record.message.trim(),
  };
}

export function isSentryEnabled(options?: {
  dsn?: string;
  environment?: string;
  enableDev?: string;
}): boolean {
  const dsn = (options?.dsn ?? process.env.NEXT_PUBLIC_SENTRY_DSN)?.trim();
  if (!dsn) return false;

  const environment = options?.environment ?? process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "development";
  const enableDev = options?.enableDev ?? process.env.NEXT_PUBLIC_SENTRY_ENABLE_DEV;
  if (environment === "development" && enableDev !== "true") {
    return false;
  }

  return true;
}

export function prepareSentryErrorEvent(event: ErrorEvent, hint?: EventHint): ErrorEvent {
  delete event.user;
  delete event.breadcrumbs;

  if (event.request) {
    event.request = { method: event.request.method };
  }

  const supabaseError =
    extractSupabaseLikeError(hint?.originalException)
    ?? extractSupabaseLikeError(event.extra?.__serialized__);

  if (supabaseError) {
    const isTimeout =
      supabaseError.code === "TIMEOUT"
      || /\bTimeoutError\b|timed out/i.test(supabaseError.message);
    const primaryException = event.exception?.values?.[0];

    if (primaryException && (primaryException.mechanism?.synthetic || primaryException.type === "Error")) {
      primaryException.type = isTimeout ? "SupabaseTimeoutError" : "SupabaseError";
      primaryException.value = supabaseError.code
        ? `[${supabaseError.code}] ${supabaseError.message}`
        : supabaseError.message;
    }

    if (supabaseError.code) {
      event.tags = {
        ...event.tags,
        supabase_error_code: supabaseError.code,
      };
    }
  }

  const transaction = event.transaction?.trim();
  if (!event.fingerprint?.length && transaction && API_ROUTE_TRANSACTION_PATTERN.test(transaction)) {
    event.fingerprint = ["{{ default }}", transaction];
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
  const environment = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "development";

  return {
    dsn,
    enabled: isSentryEnabled({
      dsn,
      environment,
      enableDev: process.env.NEXT_PUBLIC_SENTRY_ENABLE_DEV,
    }),
    environment,
    tracesSampleRate: parseSampleRate(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    ),
    sendDefaultPii: false,
    beforeSend: prepareSentryErrorEvent,
  };
}

export function getServerSentryOptions() {
  const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;
  const environment = process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "development";

  return {
    dsn,
    enabled: isSentryEnabled({
      dsn,
      environment,
      enableDev: process.env.NEXT_PUBLIC_SENTRY_ENABLE_DEV,
    }),
    environment,
    tracesSampleRate: parseSampleRate(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    ),
    sendDefaultPii: false,
    beforeSend: prepareSentryErrorEvent,
  };
}
