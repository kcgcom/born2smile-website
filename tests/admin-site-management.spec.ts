import { expect, test } from "@playwright/test";
import { setupOutcomes } from "./helpers/admin-outcomes";

test("시스템 상태의 환경변수 항목은 환경 배지·대체 충족 표기와 복사 재시도를 표시한다", async ({ page }) => {
  await setupOutcomes(page);
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async () => {} } });
  });
  await page.route("**/api/admin/sentry-issues*", route => route.fulfill({ json: { data: { configured: true, items: [] } } }));
  await page.route("**/api/dev/env-status", route => route.fulfill({ json: { data: {
    runtime: { environment: "local", label: "로컬 개발" },
    summary: {
      total: 4,
      configured: 2,
      applicableTotal: 2,
      applicableConfigured: 2,
      satisfied: 1,
      notApplicable: 1,
      missingRequired: 0,
      missingOptional: 0,
      missing: 0,
    },
    variables: [
      { key: "TEST_PUBLIC_VALUE", label: "테스트 주소", configured: true, copyable: true, scope: "public", required: false, group: "supabase", status: "configured", statusNote: null },
      { key: "TEST_STATUS_ONLY", label: "상태 전용 설정", configured: true, copyable: false, scope: "private", required: false, group: "supabase", status: "configured", statusNote: null },
      { key: "GOOGLE_SERVICE_ACCOUNT_KEY", label: "Google 서비스 계정 JSON", configured: false, copyable: true, scope: "private", required: false, group: "google", status: "satisfied", statusNote: "로컬 ADC 사용 중" },
      { key: "DATABASE_WEBHOOK_SECRET", label: "DB 캐시 갱신 웹훅 인증 키", configured: false, copyable: false, scope: "private", required: false, group: "infra", vercelOnly: true, status: "not-applicable", statusNote: "운영 전용" },
    ],
  } } }));
  let fail = true;
  await page.route("**/api/dev/env-value?*", route => fail
    ? route.fulfill({ status: 503, json: { message: "테스트 복사 실패" } })
    : route.fulfill({ json: { data: { value: "test-value" } } }));
  await page.setViewportSize({ width: 360, height: 844 });
  await page.goto("/admin/system/overview");
  const envSection = page.getByRole("region", { name: "환경변수 상태" });
  const runtimeBadge = envSection.getByText("로컬 개발", { exact: true });
  await expect(runtimeBadge).toBeVisible();
  await expect(runtimeBadge).toHaveAttribute("aria-label", "현재 환경: 로컬 개발");
  await expect(envSection.getByRole("button", { name: /^환경변수 상세 목록/ })).toContainText("2/2 설정됨");
  await expect(envSection.getByRole("button", { name: /^환경변수 상세 목록/ })).toContainText("운영 전용 1 · 대체 충족 1");
  await envSection.getByRole("button", { name: /^환경변수 상세 목록/ }).click();
  await expect(envSection.getByText("상태 전용 설정", { exact: true })).toBeVisible();
  await expect(envSection.getByRole("button", { name: "상태 전용 설정 값 복사" })).toHaveCount(0);
  await expect(envSection.getByText("로컬 ADC 사용 중", { exact: true })).toBeVisible();
  await expect(envSection.getByText("운영 전용", { exact: true })).toBeVisible();
  const copy = envSection.getByRole("button", { name: "테스트 주소 값 복사" });
  const copyBox = (await copy.boundingBox())!;
  expect(copyBox.width).toBeGreaterThanOrEqual(44);
  expect(copyBox.height).toBeGreaterThanOrEqual(44);
  await copy.click();
  await expect(envSection.getByRole("status")).toHaveText("복사 실패");
  fail = false;
  await copy.click();
  await expect(envSection.getByRole("status")).toHaveText("복사 완료");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
});
