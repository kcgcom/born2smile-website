import { expect, test } from "@playwright/test";
import { setupOutcomes } from "./helpers/admin-outcomes";

test("시스템 상태의 환경변수 항목은 복사 실패와 재시도 성공을 해당 항목에 표시한다", async ({ page }) => {
  await setupOutcomes(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} } });
  });
  await page.route("**/api/admin/sentry-issues*", route => route.fulfill({ json: { data: { configured: true, items: [] } } }));
  await page.route("**/api/dev/env-status", route => route.fulfill({ json: { data: {
    summary: { total: 2, configured: 2, missing: 0 },
    variables: [
      { key: "TEST_PUBLIC_VALUE", label: "테스트 주소", configured: true, copyable: true, scope: "public", required: false, group: "supabase" },
      { key: "TEST_STATUS_ONLY", label: "상태 전용 설정", configured: true, copyable: false, scope: "private", required: false, group: "supabase" },
    ],
  } } }));
  let fail = true;
  await page.route("**/api/dev/env-value?*", route => fail
    ? route.fulfill({ status: 503, json: { message: "테스트 복사 실패" } })
    : route.fulfill({ json: { data: { value: "test-value" } } }));
  await page.goto("/admin/system/overview");
  const envSection = page.getByRole("region", { name: "환경변수 상태" });
  await envSection.getByRole("button", { name: /^환경변수 상세 목록/ }).click();
  await expect(envSection.getByText("상태 전용 설정", { exact: true })).toBeVisible();
  await expect(envSection.getByRole("button", { name: "상태 전용 설정 값 복사" })).toHaveCount(0);
  const copy = envSection.getByRole("button", { name: "테스트 주소 값 복사" });
  await copy.click();
  await expect(envSection.getByRole("status")).toHaveText("복사 실패");
  fail = false;
  await copy.click();
  await expect(envSection.getByRole("status")).toHaveText("복사 완료");
});
