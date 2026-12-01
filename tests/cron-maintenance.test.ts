import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { selectScheduledIndexNowPosts, type ScheduledIndexNowPost } from "../lib/indexnow";
import { selectDeletableSyncJobIds } from "../lib/admin-searchad-snapshots";

describe("selectScheduledIndexNowPosts", () => {
  const posts: ScheduledIndexNowPost[] = [
    { slug: "today-post", category: "implant", date: "2026-12-01" },
    { slug: "missed-yesterday", category: "prevention", date: "2026-11-30" },
    { slug: "already-accepted", category: "orthodontics", date: "2026-11-29" },
    { slug: "future-post", category: "pediatric", date: "2026-12-02" },
  ];

  test("당일 글은 항상 포함하고, 최근 미접수 과거 글만 보정 대상으로 선별한다", () => {
    const result = selectScheduledIndexNowPosts(
      posts,
      "2026-12-01",
      new Set(["post:already-accepted", "post:today-post"]),
    );

    assert.deepEqual(result.todayPosts.map((p) => p.slug), ["today-post"]);
    assert.deepEqual(result.catchupPosts.map((p) => p.slug), ["missed-yesterday"]);
  });

  test("과거 글이 모두 접수된 상태라면 보정 대상이 비어 있다", () => {
    const result = selectScheduledIndexNowPosts(
      posts,
      "2026-12-01",
      new Set(["post:missed-yesterday", "post:already-accepted"]),
    );

    assert.deepEqual(result.todayPosts.map((p) => p.slug), ["today-post"]);
    assert.deepEqual(result.catchupPosts, []);
  });
});

describe("selectDeletableSyncJobIds", () => {
  test("활성 스냅샷 포인터가 참조 중인 job_id는 삭제 후보에서 제외한다", () => {
    const deletable = selectDeletableSyncJobIds(
      ["job-old-1", "job-active-searchad", "job-old-2", "job-active-datalab"],
      ["job-active-searchad", "job-active-datalab", null, undefined, ""],
    );

    assert.deepEqual(deletable, ["job-old-1", "job-old-2"]);
  });

  test("모든 후보가 보호 대상이면 빈 배열을 반환한다", () => {
    const deletable = selectDeletableSyncJobIds(
      ["job-active"],
      ["job-active"],
    );

    assert.deepEqual(deletable, []);
  });
});
