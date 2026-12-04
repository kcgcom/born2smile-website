import assert from "node:assert/strict";
import { test } from "node:test";
import {
  assertDataCacheSize,
  measureDataCacheBytes,
  OversizedDataCacheError,
  recoverOversizedDataCache,
} from "../lib/blog-cache-guard";
import { fetchSupabaseWithTimeout } from "../lib/supabase-admin";

test("fetchSupabaseWithTimeout returns 504 TIMEOUT JSON when upstream stalls", async () => {
  const stalledFetch: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(init.signal?.reason ?? new DOMException("Aborted", "AbortError"));
      });
    });

  const response = await fetchSupabaseWithTimeout("https://example.supabase.co/rest/v1/blog_posts", undefined, 25, stalledFetch);
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), { code: "TIMEOUT", message: "Request timed out" });
});

test("fetchSupabaseWithTimeout rethrows caller aborts instead of reporting timeout", async () => {
  const controller = new AbortController();
  const callerAbortFetch: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(new Error("caller-aborted"));
      });
      controller.abort();
    });

  await assert.rejects(
    fetchSupabaseWithTimeout("https://example.supabase.co/rest/v1/blog_posts", { signal: controller.signal }, 5_000, callerAbortFetch),
    /caller-aborted/,
  );
});

test("fetchSupabaseWithTimeout returns 504 TIMEOUT JSON when response body stalls", async () => {
  const stalledBodyFetch: typeof fetch = async (_input, init) => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        init?.signal?.addEventListener("abort", () => {
          controller.error(init.signal?.reason ?? new DOMException("Timed out", "TimeoutError"));
        });
      },
    });
    return new Response(stream, {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const response = await fetchSupabaseWithTimeout("https://example.supabase.co/rest/v1/rpc/read_gsc_active_sitemap", undefined, 25, stalledBodyFetch);
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), { code: "TIMEOUT", message: "Request timed out" });
});

test("fetchSupabaseWithTimeout returns 504 TIMEOUT JSON when caller AbortSignal.timeout fires", async () => {
  const stalledFetch: typeof fetch = (_input, init) =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => {
        reject(init.signal?.reason ?? new DOMException("Timed out", "TimeoutError"));
      });
    });

  const response = await fetchSupabaseWithTimeout(
    "https://example.supabase.co/rest/v1/api_cache",
    { signal: AbortSignal.timeout(25) },
    5_000,
    stalledFetch,
  );
  assert.equal(response.status, 504);
  assert.deepEqual(await response.json(), { code: "TIMEOUT", message: "Request timed out" });
});

test("fetchSupabaseWithTimeout returns normal upstream responses and preserves metadata headers", async () => {
  const okFetch: typeof fetch = async () => new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: {
      "Content-Type": "application/json",
      "Content-Range": "0-0/1",
      "Content-Encoding": "gzip",
      "Content-Length": "999",
    },
  });
  const response = await fetchSupabaseWithTimeout("https://example.supabase.co/rest/v1/blog_posts", undefined, 1_000, okFetch);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("content-range"), "0-0/1");
  assert.equal(response.headers.get("content-encoding"), null);
  assert.equal(response.headers.get("content-length"), null);
  assert.deepEqual(await response.json(), { ok: true });
});

test("fetchSupabaseWithTimeout handles 204 No Content responses cleanly", async () => {
  const noContentFetch: typeof fetch = async () => new Response(null, { status: 204 });
  const response = await fetchSupabaseWithTimeout("https://example.supabase.co/rest/v1/blog_posts", undefined, 1_000, noContentFetch);
  assert.equal(response.status, 204);
});

test("assertDataCacheSize passes payloads below the safety threshold", () => {
  const payload = [{ slug: "sample", body: "hello" }];
  assert.equal(assertDataCacheSize("test-pool", payload, 10_000), payload);
});

test("assertDataCacheSize bypasses oversized payloads via WeakMap without leaking body text", () => {
  const secretBody = "SENSITIVE_ARTICLE_BODY_MARKER_" + "x".repeat(500);
  const payload = [{ slug: "large", body: secretBody }];
  const { escapedBytes } = measureDataCacheBytes(payload);
  assert.ok(escapedBytes > 500);

  const originalWarn = console.warn;
  const warnCalls: unknown[][] = [];
  console.warn = (...args: unknown[]) => {
    warnCalls.push(args);
  };

  try {
    let caught: unknown = null;
    try {
      assertDataCacheSize("test-pool", payload, 400);
    } catch (error) {
      caught = error;
    }

    assert.ok(caught instanceof OversizedDataCacheError);
    assert.ok(!caught.message.includes("SENSITIVE_ARTICLE_BODY_MARKER"));
    assert.ok(!JSON.stringify(warnCalls).includes("SENSITIVE_ARTICLE_BODY_MARKER"));

    const recovered = recoverOversizedDataCache<typeof payload>(caught);
    assert.equal(recovered.hit, true);
    if (recovered.hit) {
      assert.equal(recovered.value, payload);
    }
    assert.deepEqual(recoverOversizedDataCache(new Error("other")), { hit: false });
  } finally {
    console.warn = originalWarn;
  }
});
