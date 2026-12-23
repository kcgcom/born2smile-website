import assert from "node:assert/strict";
import { test } from "node:test";
import { fetchSupabaseWithTimeout } from "../lib/supabase-admin";
import { isSupabaseTimeoutError } from "../lib/supabase-errors";

function createAbortAwareHangingFetch(onCall: (attempt: number) => Promise<Response> | null): typeof fetch {
  let attempt = 0;
  return (_input, init) => {
    attempt += 1;
    const customResult = onCall(attempt);
    if (customResult) return customResult;

    return new Promise<Response>((_resolve, reject) => {
      const signal = init?.signal;
      if (!signal) {
        reject(new Error("Expected AbortSignal"));
        return;
      }
      if (signal.aborted) {
        reject(signal.reason ?? new DOMException("The operation was aborted.", "AbortError"));
        return;
      }
      signal.addEventListener(
        "abort",
        () => reject(signal.reason ?? new DOMException("The operation was aborted.", "AbortError")),
        { once: true },
      );
    });
  };
}

test("fetchSupabaseWithTimeout retries GET once after timeout and succeeds", async () => {
  let calls = 0;
  const mockFetch = createAbortAwareHangingFetch((attempt) => {
    calls = attempt;
    if (attempt === 1) return null;
    return Promise.resolve(new Response(JSON.stringify({ ok: true }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    }));
  });

  const response = await fetchSupabaseWithTimeout(
    "https://example.supabase.co/rest/v1/blog_posts",
    { method: "GET" },
    60,
    mockFetch,
  );

  assert.equal(calls, 2);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
});

test("fetchSupabaseWithTimeout retries HEAD once after timeout and succeeds", async () => {
  let calls = 0;
  const mockFetch = createAbortAwareHangingFetch((attempt) => {
    calls = attempt;
    if (attempt === 1) return null;
    return Promise.resolve(new Response(null, { status: 204 }));
  });

  const response = await fetchSupabaseWithTimeout(
    "https://example.supabase.co/rest/v1/blog_posts",
    { method: "HEAD" },
    60,
    mockFetch,
  );

  assert.equal(calls, 2);
  assert.equal(response.status, 204);
});

test("fetchSupabaseWithTimeout returns 504 after two GET timeouts", async () => {
  let calls = 0;
  const mockFetch = createAbortAwareHangingFetch((attempt) => {
    calls = attempt;
    return null;
  });

  const response = await fetchSupabaseWithTimeout(
    "https://example.supabase.co/rest/v1/rpc/read_gsc_active_sitemap",
    { method: "GET" },
    60,
    mockFetch,
  );

  assert.equal(calls, 2);
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), {
    code: "TIMEOUT",
    message: "Request timed out",
  });
});

test("fetchSupabaseWithTimeout does not retry POST on timeout", async () => {
  let calls = 0;
  const mockFetch = createAbortAwareHangingFetch((attempt) => {
    calls = attempt;
    return null;
  });

  const response = await fetchSupabaseWithTimeout(
    "https://example.supabase.co/rest/v1/rpc/save_gsc_sitemap_check",
    { method: "POST", body: JSON.stringify({}) },
    40,
    mockFetch,
  );

  assert.equal(calls, 1);
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), {
    code: "TIMEOUT",
    message: "Request timed out",
  });
});

test("fetchSupabaseWithTimeout does not retry when caller signal is aborted", async () => {
  let calls = 0;
  const controller = new AbortController();
  const mockFetch: typeof fetch = (_input, init) => {
    calls += 1;
    controller.abort(new DOMException("Caller cancelled", "AbortError"));
    return Promise.reject(init?.signal?.reason ?? new DOMException("Caller cancelled", "AbortError"));
  };

  await assert.rejects(
    () =>
      fetchSupabaseWithTimeout(
        "https://example.supabase.co/rest/v1/blog_posts",
        { method: "GET", signal: controller.signal },
        100,
        mockFetch,
      ),
    (error: unknown) => error instanceof DOMException && error.name === "AbortError",
  );
  assert.equal(calls, 1);
});

test("isSupabaseTimeoutError detects TIMEOUT code and TimeoutError", () => {
  assert.equal(isSupabaseTimeoutError({ code: "TIMEOUT", message: "Request timed out" }), true);
  assert.equal(isSupabaseTimeoutError(new DOMException("Timed out", "TimeoutError")), true);
  assert.equal(
    isSupabaseTimeoutError(
      new Error("Site config clinic read failed", {
        cause: { code: "TIMEOUT", message: "Request timed out" },
      }),
    ),
    true,
  );
  assert.equal(isSupabaseTimeoutError({ code: "PGRST116", message: "No rows" }), false);
  assert.equal(isSupabaseTimeoutError(new Error("Other error")), false);
  assert.equal(isSupabaseTimeoutError(null), false);
});
