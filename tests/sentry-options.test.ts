import assert from "node:assert/strict";
import { test } from "node:test";
import type { ErrorEvent } from "@sentry/nextjs";
import { isSentryEnabled, prepareSentryErrorEvent } from "../sentry-options";

test("isSentryEnabled disables local development and requires a non-empty DSN", () => {
  const dsn = "https://public@example.ingest.sentry.io/123";

  assert.equal(isSentryEnabled({ dsn: "", environment: "production" }), false);
  assert.equal(isSentryEnabled({ dsn: "   ", environment: "production" }), false);
  assert.equal(isSentryEnabled({ dsn, environment: "production" }), true);
  assert.equal(isSentryEnabled({ dsn, environment: "preview" }), true);
  assert.equal(isSentryEnabled({ dsn, environment: "development" }), false);
});

test("prepareSentryErrorEvent scrubs PII fields and keeps only request method", () => {
  const event: ErrorEvent = {
    type: undefined,
    user: { email: "admin@example.com" },
    breadcrumbs: [{ message: "sensitive" }],
    request: { method: "GET", url: "https://www.born2smile.co.kr/admin", headers: { authorization: "Bearer secret" } },
  };

  const prepared = prepareSentryErrorEvent(event);
  assert.equal(prepared.user, undefined);
  assert.equal(prepared.breadcrumbs, undefined);
  assert.deepEqual(prepared.request, { method: "GET" });
});

test("prepareSentryErrorEvent separates API routes and normalizes Supabase timeout objects", () => {
  const blogPostsEvent: ErrorEvent = {
    type: undefined,
    transaction: "GET /api/admin/blog-posts",
    extra: {
      __serialized__: { code: "TIMEOUT", message: "Request timed out" },
    },
    exception: {
      values: [{
        type: "Error",
        value: "Request timed out",
        mechanism: { type: "generic", synthetic: true, handled: true },
      }],
    },
  };

  const plannerEvent: ErrorEvent = {
    type: undefined,
    transaction: "GET /api/admin/content-planner",
    exception: {
      values: [{
        type: "Error",
        value: "Request timed out",
        mechanism: { type: "generic", synthetic: true, handled: true },
      }],
    },
  };

  const preparedBlogPosts = prepareSentryErrorEvent(blogPostsEvent);
  const preparedPlanner = prepareSentryErrorEvent(plannerEvent, {
    originalException: { code: "TIMEOUT", message: "Request timed out" },
  });

  assert.equal(preparedBlogPosts.exception?.values?.[0]?.type, "SupabaseTimeoutError");
  assert.equal(preparedBlogPosts.exception?.values?.[0]?.value, "[TIMEOUT] Request timed out");
  assert.equal(preparedBlogPosts.exception?.values?.[0]?.mechanism?.synthetic, undefined);
  assert.equal(preparedBlogPosts.tags?.supabase_error_code, "TIMEOUT");
  assert.deepEqual(preparedBlogPosts.fingerprint, ["{{ default }}", "GET /api/admin/blog-posts"]);

  assert.equal(preparedPlanner.exception?.values?.[0]?.type, "SupabaseTimeoutError");
  assert.equal(preparedPlanner.exception?.values?.[0]?.value, "[TIMEOUT] Request timed out");
  assert.equal(preparedPlanner.exception?.values?.[0]?.mechanism?.synthetic, undefined);
  assert.deepEqual(preparedPlanner.fingerprint, ["{{ default }}", "GET /api/admin/content-planner"]);
  assert.notDeepEqual(preparedBlogPosts.fingerprint, preparedPlanner.fingerprint);
});

test("prepareSentryErrorEvent derives API route fingerprint from stacktrace when transaction is missing", () => {
  const plannerWithoutTx: ErrorEvent = {
    type: undefined,
    exception: {
      values: [{
        type: "Error",
        value: "Request timed out",
        mechanism: { type: "generic", synthetic: true, handled: true },
        stacktrace: {
          frames: [
            { filename: "node:internal/process/task_queues", in_app: false },
            { filename: "../../../app/api/admin/content-planner/route.ts", module: "app/api/admin/content-planner/route", in_app: true },
          ],
        },
      }],
    },
  };
  const cronWithoutTx: ErrorEvent = {
    type: undefined,
    request: { method: "GET" },
    exception: {
      values: [{
        type: "Error",
        value: "Request timed out",
        mechanism: { type: "generic", synthetic: true, handled: true },
        stacktrace: {
          frames: [
            { filename: "../../../app/api/cron/indexing-monitor/route.ts", in_app: true },
          ],
        },
      }],
    },
  };

  const preparedPlanner = prepareSentryErrorEvent(plannerWithoutTx, {
    originalException: { code: "TIMEOUT", message: "Request timed out" },
  });
  const preparedCron = prepareSentryErrorEvent(cronWithoutTx, {
    originalException: { code: "TIMEOUT", message: "Request timed out" },
  });

  assert.deepEqual(preparedPlanner.fingerprint, ["{{ default }}", "/api/admin/content-planner"]);
  assert.deepEqual(preparedCron.fingerprint, ["{{ default }}", "GET /api/cron/indexing-monitor"]);
  assert.notDeepEqual(preparedPlanner.fingerprint, preparedCron.fingerprint);
});

test("prepareSentryErrorEvent normalizes Error instances wrapping a Supabase timeout cause", () => {
  const wrappedEvent: ErrorEvent = {
    type: undefined,
    transaction: "GET /api/internal/clinic-status",
    exception: {
      values: [{
        type: "Error",
        value: "Site config clinic read failed",
        mechanism: { type: "generic", handled: true },
      }],
    },
  };

  const prepared = prepareSentryErrorEvent(wrappedEvent, {
    originalException: new Error("Site config clinic read failed", {
      cause: { code: "TIMEOUT", message: "Request timed out" },
    }),
  });

  assert.equal(prepared.exception?.values?.[0]?.type, "SupabaseTimeoutError");
  assert.equal(
    prepared.exception?.values?.[0]?.value,
    "Site config clinic read failed ([TIMEOUT] Request timed out)",
  );
  assert.equal(prepared.tags?.supabase_error_code, "TIMEOUT");
});

test("prepareSentryErrorEvent normalizes PostgREST errors and raw TimeoutError objects", () => {
  const postgrestEvent: ErrorEvent = {
    type: undefined,
    transaction: "POST /api/admin/blog-posts",
    exception: {
      values: [{
        type: "Error",
        value: "duplicate key value violates unique constraint",
        mechanism: { type: "generic", synthetic: true, handled: true },
      }],
    },
  };

  const preparedPostgrest = prepareSentryErrorEvent(postgrestEvent, {
    originalException: {
      code: "23505",
      message: "duplicate key value violates unique constraint",
      details: null,
      hint: null,
    },
  });

  assert.equal(preparedPostgrest.exception?.values?.[0]?.type, "SupabaseError");
  assert.equal(preparedPostgrest.exception?.values?.[0]?.value, "[23505] duplicate key value violates unique constraint");
  assert.equal(preparedPostgrest.tags?.supabase_error_code, "23505");

  const bodyTimeoutEvent: ErrorEvent = {
    type: undefined,
    transaction: "GET /api/admin/indexing-status",
    extra: {
      __serialized__: {
        code: "",
        details: "TimeoutError: The operation was aborted due to timeout",
        hint: "",
        message: "TimeoutError: The operation was aborted due to timeout",
      },
    },
    exception: {
      values: [{
        type: "Error",
        value: "TimeoutError: The operation was aborted due to timeout",
        mechanism: { type: "generic", synthetic: true, handled: true },
      }],
    },
  };

  const preparedBodyTimeout = prepareSentryErrorEvent(bodyTimeoutEvent);
  assert.equal(preparedBodyTimeout.exception?.values?.[0]?.type, "SupabaseTimeoutError");
  assert.equal(preparedBodyTimeout.exception?.values?.[0]?.value, "TimeoutError: The operation was aborted due to timeout");
  assert.equal(preparedBodyTimeout.tags?.supabase_error_code, undefined);
});

test("prepareSentryErrorEvent preserves custom fingerprint and ignores non-API transactions", () => {
  const customFingerprintEvent: ErrorEvent = {
    type: undefined,
    transaction: "GET /api/admin/blog-posts",
    fingerprint: ["custom-group"],
  };
  assert.deepEqual(prepareSentryErrorEvent(customFingerprintEvent).fingerprint, ["custom-group"]);

  const pageEvent: ErrorEvent = {
    type: undefined,
    transaction: "/treatments/implant",
  };
  assert.equal(prepareSentryErrorEvent(pageEvent).fingerprint, undefined);
});
