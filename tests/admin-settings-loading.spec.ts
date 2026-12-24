import { expect, test, type Page } from "@playwright/test";
import { mockAdminSession } from "./helpers/admin-auth";
import type { SiteHours } from "../lib/site-config-supabase";

const FIXTURES = {
  clinic: {
    name: "테스트 치과",
    nameEn: "Test Clinic",
    slogan: "테스트 슬로건",
    phone: "031-000-0000",
    address: "경기도 김포시 테스트로 123, 테스트빌딩 2층 진료실 201호",
    addressShort: "김포",
    neighborhood: "김포",
    landmarks: "테스트 아파트 101동 대각선\n테스트 카페 맞은편",
    representative: "테스트",
    businessNumber: "000-00-00000",
  },
  hours: {
    schedule: [
      { day: "월요일", open: true, time: "09:30 - 18:30" },
      { day: "수요일", open: false, time: "휴진" },
      { day: "일요일", open: false, time: "휴진" },
    ],
    exceptions: [],
    lunchTime: "13:00 - 14:00",
    closedDays: "수요일, 일요일",
    notice: "테스트 공지",
  },
  links: { kakaoChannel: "", instagram: "https://www.instagram.com/test", naverBlog: "", naverMap: "", kakaoMap: "" },
};

const TITLES = { clinic: "병원 정보", hours: "진료시간", links: "SNS 링크" } as const;
type Section = keyof typeof FIXTURES;

function settingsSection(page: Page, section: Section) {
  return page.getByRole("region", { name: TITLES[section], exact: true });
}

async function openSettings(page: Page, section: Section, initial: "error" | "empty" | "success" = "error", hours: SiteHours = FIXTURES.hours) {
  await mockAdminSession(page, { email: "citation-test@example.invalid" });
  let state = initial;
  const requests: string[] = [];
  const fixtures = structuredClone({ ...FIXTURES, hours });
  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("auth-check")) return route.fulfill({ json: { ok: true, access: { isOwner: true } } });
    if (path.endsWith("/search-console")) return route.fulfill({ json: { data: null } });
    if (path.endsWith("/blog-posts")) return route.fulfill({ json: { data: [] } });
    if (path.endsWith("/blog-feedback")) return route.fulfill({ json: { data: { feedback: {}, totalResponses: 0 } } });
    const key = path.split("/").at(-1) as Section;
    if (route.request().method() !== "GET") return route.fulfill({ status: 400, json: { message: "테스트 쓰기 차단" } });
    requests.push(key);
    if (key === section && state === "error") return route.fulfill({ status: 503, json: { message: "테스트 조회 실패" } });
    if (key === section && state === "empty") return route.fulfill({ json: { data: null } });
    return route.fulfill({ json: { data: fixtures[key] ?? {} } });
  });
  await page.goto("/admin/operations/settings");
  return {
    requests,
    setState: (next: typeof state) => { state = next; },
  };
}

for (const section of ["clinic", "hours", "links"] as const) {
  for (const failure of ["error", "empty"] as const) {
    test(`${TITLES[section]} ${failure} 응답은 오류를 표시하고 재시도로 복구한다`, async ({ page }) => {
      const mock = await openSettings(page, section, failure);
      const alert = page.getByRole("alert").filter({ hasText: TITLES[section] });
      await expect(alert).toBeVisible();
      if (failure === "error") await expect(alert).toContainText("테스트 조회 실패");
      for (const other of ["clinic", "hours", "links"] as const) {
        if (other !== section) await expect(settingsSection(page, other)).toBeVisible();
      }
      const before = mock.requests.filter((key) => key === section).length;
      mock.setState("success");
      await alert.getByRole("button", { name: "다시 시도" }).click();
      await expect(alert).toHaveCount(0);
      await expect(settingsSection(page, section)).toBeVisible();
      expect(mock.requests.filter((key) => key === section).length).toBeGreaterThan(before);
    });
  }
}

test("병원 설정은 병원 정보·진료시간·SNS 링크를 읽기 전용으로 표시한다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await openSettings(page, "clinic", "success");

  await expect(page.getByRole("heading", { level: 1, name: "병원 설정", exact: true })).toHaveCount(1);
  const settingsLink = page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("link", { name: "설정", exact: true });
  await expect(settingsLink).toHaveAttribute("aria-current", "page");
  const settingsTabs = page.getByRole("navigation", { name: "설정 세부 화면", exact: true });
  await expect(settingsTabs.getByRole("link")).toHaveText(["병원 정보", "시즌 테마"]);
  await expect(settingsTabs.getByRole("link", { name: "병원 정보", exact: true })).toHaveAttribute("aria-current", "page");

  const clinic = settingsSection(page, "clinic");
  await expect(clinic.getByRole("heading", { name: "테스트 치과", exact: true })).toBeVisible();
  await expect(clinic.getByText(FIXTURES.clinic.nameEn, { exact: true })).toBeVisible();
  await expect(clinic.getByText(FIXTURES.clinic.slogan, { exact: true })).toBeVisible();
  await expect(clinic.getByText(FIXTURES.clinic.phone, { exact: true })).toBeVisible();
  await expect(clinic.getByText(FIXTURES.clinic.address, { exact: true })).toBeVisible();
  await expect(clinic.getByText("테스트 아파트 101동 대각선", { exact: true })).toBeVisible();
  await expect(clinic.getByText(FIXTURES.clinic.representative, { exact: true })).toBeVisible();
  await expect(clinic.getByText(FIXTURES.clinic.businessNumber, { exact: true })).toBeVisible();
  await expect(clinic.getByText("면허번호", { exact: true })).toHaveCount(0);
  await expect(clinic.getByText("요양기관번호", { exact: true })).toHaveCount(0);
  await expect(clinic.getByText("보험서류 전화번호", { exact: true })).toHaveCount(0);

  const hours = settingsSection(page, "hours");
  await expect(hours.getByText("09:30 - 18:30", { exact: true })).toBeVisible();

  const links = settingsSection(page, "links");
  await expect(links.getByText("인스타그램", { exact: true })).toBeVisible();
  await expect(links.getByText(FIXTURES.links.instagram, { exact: true })).toBeVisible();

  for (const section of ["clinic", "hours"] as const) {
    const card = settingsSection(page, section);
    await expect(card.getByRole("button", { name: "편집", exact: true })).toHaveCount(0);
  }
  await expect(links.getByRole("button", { name: "편집", exact: true })).toBeVisible();

  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("로그인 세션 보안 카드에서 다른 모든 기기 로그아웃을 2단계 확인 후 실행한다", async ({ page }) => {
  await mockAdminSession(page, { email: "owner@example.invalid" });
  let revokeCalls = 0;

  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth-check")) {
      return route.fulfill({
        json: { ok: true, email: "owner@example.invalid", access: { isOwner: true }, sessionMode: "trusted" },
      });
    }
    if (path.endsWith("/auth/revoke-others") && route.request().method() === "POST") {
      revokeCalls += 1;
      return route.fulfill({ json: { ok: true, data: { revokedBefore: 1_800_000_000, sessionMode: "trusted" } } });
    }
    const key = path.split("/").at(-1) as Section;
    return route.fulfill({ json: { data: FIXTURES[key] ?? {} } });
  });

  await page.goto("/admin/operations/settings");
  const securityCard = page.getByRole("region", { name: "로그인 세션 보안", exact: true });
  await expect(securityCard.getByText("개인 기기 · 30일 자동 연장", { exact: true })).toBeVisible();

  await securityCard.getByRole("button", { name: "다른 모든 기기에서 로그아웃", exact: true }).click();
  expect(revokeCalls).toBe(0);

  await securityCard.getByRole("button", { name: "지금 모든 다른 기기 로그아웃", exact: true }).click();
  expect(revokeCalls).toBe(1);
  await expect(securityCard.getByRole("status")).toContainText("현재 기기를 제외한 모든 브라우저·기기의 관리자 세션을 만료했습니다.");
});

test("열어 둔 대시보드에서 API가 401을 반환하면 세션 만료 배너를 표시하고 현재 경로를 보존해 재로그인한다", async ({ page }) => {
  await mockAdminSession(page, { email: "owner@example.invalid" });

  await page.route("**/api/admin/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth-check")) {
      return route.fulfill({
        json: { ok: true, email: "owner@example.invalid", access: { isOwner: true }, sessionMode: "short" },
      });
    }
    if (path.endsWith("/auth/revoke-others") && route.request().method() === "POST") {
      return route.fulfill({
        status: 401,
        json: { error: "UNAUTHORIZED", message: "다른 기기에서 로그아웃되어 세션이 만료되었습니다" },
      });
    }
    const key = path.split("/").at(-1) as Section;
    return route.fulfill({ json: { data: FIXTURES[key] ?? {} } });
  });

  await page.goto("/admin/operations/settings");
  const securityCard = page.getByRole("region", { name: "로그인 세션 보안", exact: true });
  await securityCard.getByRole("button", { name: "다른 모든 기기에서 로그아웃", exact: true }).click();
  await securityCard.getByRole("button", { name: "지금 모든 다른 기기 로그아웃", exact: true }).click();

  const expiredBanner = page.getByRole("alert").filter({ hasText: "관리자 세션이 만료되었거나" });
  await expect(expiredBanner).toBeVisible();
  // 작업 중인 화면은 강제로 지워지지 않고 유지된다
  await expect(settingsSection(page, "clinic")).toBeVisible();

  // 쿠키가 무효화된 상태를 가정해 다시 로그인 클릭 시 ?next= 경로 보존 확인
  await page.context().clearCookies();
  await expiredBanner.getByRole("button", { name: "다시 로그인", exact: true }).click();
  await expect(page).toHaveURL("/admin/login?next=%2Fadmin%2Foperations%2Fsettings");
});
