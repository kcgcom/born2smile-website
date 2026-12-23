import type { ErrorEvent, EventHint } from "@sentry/nextjs";

const API_ROUTE_TRANSACTION_PATTERN = /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS) \/api\//;
const API_ROUTE_FRAME_PATTERN = /(?:^|\/)(app\/api\/.+?\/route)(?:\.[cm]?[jt]sx?)?$/;

interface SupabaseLikeError {
  code?: string;
  message: string;
  fromCause?: boolean;
}

function extractSupabaseLikeError(candidate: unknown, depth = 0): SupabaseLikeError | null {
  if (!candidate || typeof candidate !== "object" || depth > 3) {
    return null;
  }

  if (candidate instanceof Error) {
    const cause = "cause" in candidate ? (candidate as Error & { cause?: unknown }).cause : undefined;
    const fromCause = extractSupabaseLikeError(cause, depth + 1);
    return fromCause ? { ...fromCause, fromCause: true } : null;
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

function extractApiRouteFromStacktrace(event: ErrorEvent): string | null {
  const frames = event.exception?.values?.[0]?.stacktrace?.frames;
  if (!frames?.length) return null;

  for (let index = frames.length - 1; index >= 0; index -= 1) {
    const frame = frames[index];
    if (frame.in_app === false) continue;

    for (const raw of [frame.module, frame.filename, frame.abs_path]) {
      if (typeof raw !== "string" || !raw) continue;
      const normalized = raw.replaceAll("\\", "/");
      const match = normalized.match(API_ROUTE_FRAME_PATTERN);
      if (match) {
        const routePath = `/${match[1].replace(/^app\//, "").replace(/\/route$/, "")}`;
        const method = event.request?.method?.trim().toUpperCase();
        return method ? `${method} ${routePath}` : routePath;
      }
    }
  }

  return null;
}

export function isSentryEnabled(options?: {
  dsn?: string;
  environment?: string;
}): boolean {
  const dsn = (options?.dsn ?? process.env.NEXT_PUBLIC_SENTRY_DSN)?.trim();
  if (!dsn) return false;

  const environment = options?.environment ?? process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? "development";
  if (environment === "development") {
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
      const formattedSupabaseMessage = supabaseError.code
        ? `[${supabaseError.code}] ${supabaseError.message}`
        : supabaseError.message;
      const existingValue = primaryException.value?.trim();

      primaryException.type = isTimeout ? "SupabaseTimeoutError" : "SupabaseError";
      primaryException.value = supabaseError.fromCause && existingValue && !existingValue.includes(formattedSupabaseMessage)
        ? `${existingValue} (${formattedSupabaseMessage})`
        : formattedSupabaseMessage;
      if (primaryException.mechanism?.synthetic) {
        delete primaryException.mechanism.synthetic;
      }
    }

    if (supabaseError.code) {
      event.tags = {
        ...event.tags,
        supabase_error_code: supabaseError.code,
      };
    }
  }

  const transaction = event.transaction?.trim();
  if (!event.fingerprint?.length) {
    if (transaction && API_ROUTE_TRANSACTION_PATTERN.test(transaction)) {
      event.fingerprint = ["{{ default }}", transaction];
    } else {
      const fallbackApiRoute = extractApiRouteFromStacktrace(event);
      if (fallbackApiRoute) {
        event.fingerprint = ["{{ default }}", fallbackApiRoute];
      }
    }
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
    }),
    environment,
    // 클라이언트는 에러 모니터링만 유지하고 브라우저 트레이싱 오버헤드는 끈다(서버 트레이싱은 getServerSentryOptions에서 유지).
    tracesSampleRate: 0,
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
    }),
    environment,
    tracesSampleRate: parseSampleRate(
      process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    ),
    sendDefaultPii: false,
    beforeSend: prepareSentryErrorEvent,
  };
}
