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

test("fetchSupabaseWithTimeout returns normal upstream responses", async () => {
  const okFetch: typeof fetch = async () => Response.json({ ok: true });
  const response = await fetchSupabaseWithTimeout("https://example.supabase.co/rest/v1/blog_posts", undefined, 1_000, okFetch);
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { ok: true });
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
