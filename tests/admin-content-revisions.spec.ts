import { expect, test, type Page } from "@playwright/test";
import { mockAdminSession } from "./helpers/admin-auth";

const ID = "00000000-0000-4000-8000-000000000001";
const CONTENT = { title: "수정 전 원본 제목", subtitle: "원본의 충분한 길이 부제입니다", excerpt: "원본 요약을 확인하기 위한 충분한 길이의 설명입니다.", category: "implant", tags: [], blocks: [{ type: "paragraph", text: "수정 전 원본에 작성된 충분한 길이의 설명입니다." }] };
async function openRevision(page: Page, options: { conflict?: boolean; failApply?: boolean; sourceError?: boolean; applied?: boolean; cacheRefreshPending?: boolean; hold?: Promise<void> } = {}) {
  await mockAdminSession(page, { email: "citation-test@example.invalid" });
  let applied = options.applied ?? false;
  let fail = options.failApply ?? false;
  const writes: unknown[] = [];
  await page.route("**/api/admin/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("auth-check")) return route.fulfill({ json: { ok: true, access: { isOwner: true, permissions: ["operations", "content", "staff"] } } });
    if (path.endsWith("/apply") && route.request().method() === "POST") {
      writes.push(route.request().postDataJSON());
      if (options.hold) await options.hold;
      if (fail) return route.fulfill({ status: 409, json: { message: "원본이 변경됐습니다. 최신 원본으로 다시 작성하세요." } });
      applied = true;
      return route.fulfill({ json: { data: { status: "applied", ...(options.cacheRefreshPending ? { cacheRefreshPending: true } : {}) } } });
    }
    if (route.request().method() !== "GET") return route.fulfill({ status: 400, json: { message: "테스트 쓰기 차단" } });
    if (path.endsWith("/source")) {
      if (options.sourceError) return route.fulfill({ status: 503, json: { message: "최신 원본 조회 실패" } });
      return route.fulfill({ json: { data: { revision: options.conflict || applied ? "new-revision" : ID, published: true, date: "2020-01-01" } } });
    }
    return route.fulfill({ json: { data: { id: ID, slug: "revision-example", base_revision: ID, original: CONTENT,
      candidate: { ...CONTENT, title: "수정 후 검토할 제목", blocks: [{ type: "paragraph", text: "수정 후에 추가한 충분한 길이의 설명과 안내입니다." }] },
      reason: "부족했던 환자 안내를 보강합니다.", status: applied ? "applied" : "draft", created_at: "2026-11-15T00:00:00Z" } } });
  });
  await page.goto(`/admin/content/revisions/${ID}`);
  return { writes, succeed: () => { fail = false; } };
}

test("관리자가 수정 전후를 검토하고 동의한 뒤 한 번만 반영한다", async ({ page }) => {
  const { writes } = await openRevision(page);
  await expect(page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("link", { name: "작업함", exact: true })).toHaveAttribute("aria-current", "location");
  await expect(page.getByRole("navigation", { name: "작업함 세부 화면", exact: true }).getByRole("link", { name: "작업 목록", exact: true })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { name: "수정 후 검토할 제목", exact: true })).toBeVisible();
  const apply = page.getByRole("button", { name: "검토한 수정안 반영", exact: true });
  await expect(apply).toBeDisabled();
  await page.getByRole("button", { name: "수정 전", exact: true }).click();
  await expect(page.getByRole("heading", { name: CONTENT.title, exact: true })).toBeVisible();
  await page.getByRole("button", { name: "수정 후", exact: true }).click();
  await page.getByRole("checkbox").check();
  await apply.click();
  await expect(page.getByRole("status").filter({ hasText: "수정안을 반영했습니다." })).toBeVisible();
  await expect(apply).toHaveCount(0);
  expect(writes).toEqual([{ confirm: true }]);
});

for (const mode of ["conflict", "sourceError", "applied"] as const) {
  test(`${mode} 상태에서는 수정안을 반영하지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    const { writes } = await openRevision(page, { [mode]: true });
    const apply = page.getByRole("button", { name: "검토한 수정안 반영", exact: true });
    if (mode === "applied") await expect(apply).toHaveCount(0);
    else {
      await expect(page.getByText(mode === "conflict" ? /원본이 변경됐습니다/ : "최신 원본 조회 실패")).toBeVisible();
      await expect(apply).toBeDisabled();
    }
    expect(writes).toHaveLength(0);
  });
}

test("반영 요청이 충돌하면 오류와 수정안을 유지한다", async ({ page }) => {
  const { writes } = await openRevision(page, { failApply: true });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "검토한 수정안 반영", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "원본이 변경됐습니다" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "수정 후 검토할 제목", exact: true })).toBeVisible();
  expect(writes).toHaveLength(1);
});

test("반영 중 확인과 버튼을 잠가 중복 반영을 막는다", async ({ page }) => {
  let release!: () => void;
  const hold = new Promise<void>(resolve => { release = resolve; });
  const { writes } = await openRevision(page, { hold });
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "검토한 수정안 반영", exact: true }).click();
  await expect(page.getByRole("button", { name: "반영 중…", exact: true })).toBeDisabled();
  await expect(page.getByRole("checkbox")).toBeDisabled();
  expect(writes).toHaveLength(1);
  release();
  await expect(page.getByRole("status").filter({ hasText: "수정안을 반영했습니다." })).toBeVisible();
});

test("수정안 반영 후 공개 캐시 갱신이 지연되면 조건부 재갱신 버튼으로 복구한다", async ({ page }) => {
  await openRevision(page, { cacheRefreshPending: true });
  let failRevalidate = true;
  const revalidatePayloads: unknown[] = [];
  await page.route("**/api/admin/revalidate", route => {
    revalidatePayloads.push(route.request().postDataJSON());
    return route.fulfill({
      status: failRevalidate ? 503 : 200,
      json: failRevalidate ? { message: "일시 오류" } : { data: { revalidated: true, target: "blog" } },
    });
  });

  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "검토한 수정안 반영", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "수정안을 반영했습니다." })).toBeVisible();

  const retryButton = page.getByRole("button", { name: "공개 캐시 다시 갱신", exact: true });
  await expect(retryButton).toBeVisible();
  await retryButton.click();
  await expect(page.getByRole("alert").filter({ hasText: "공개 캐시 재갱신에 실패했습니다: 일시 오류" })).toBeVisible();

  failRevalidate = false;
  await retryButton.click();
  await expect(page.getByRole("status").filter({ hasText: "공개 캐시를 갱신했습니다." })).toBeVisible();
  await expect(retryButton).toHaveCount(0);
  expect(revalidatePayloads).toEqual([
    { target: "blog", slug: "revision-example" },
    { target: "blog", slug: "revision-example" },
  ]);
});
