import { expect, test } from "./helpers/hydrated-test";
import { openMobileMenu } from "./helpers/mobile-menu";

test.describe("현재 진료 상태 안내", () => {
  test("평일 진료 중에는 홈 중앙·스크롤 후 헤더·모바일 메뉴·문의 페이지에 진료 중 상태와 오늘 요일을 표시한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-07T10:30:00+09:00") }); // 월요일 오전
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");

    const heroStatus = page.getByTestId("hero-clinic-status");
    await expect(heroStatus).toBeVisible();
    await expect(heroStatus).toContainText("진료 중");
    await expect(heroStatus).toContainText("오후 6:30 마감");
    await expect(heroStatus).toHaveAttribute("href", "/contact");

    const mobileHeaderTrigger = page.getByTestId("header-status-trigger");
    await expect(mobileHeaderTrigger).toHaveAttribute("tabindex", "-1");
    await expect(page.getByTestId("mobile-nav-status-dot")).toHaveCount(0);

    await page.evaluate(() => window.scrollTo(0, 620));
    await expect(mobileHeaderTrigger).not.toHaveAttribute("tabindex", "-1");
    await expect(mobileHeaderTrigger).toBeVisible();
    await expect(mobileHeaderTrigger).toContainText("진료 중");

    await mobileHeaderTrigger.click();
    const popover = page.getByTestId("header-status-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toContainText("오후 6:30 마감");
    await page.keyboard.press("Escape");

    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(mobileHeaderTrigger).toHaveAttribute("tabindex", "-1");

    const mobileMenu = await openMobileMenu(page);
    const mobileStatus = mobileMenu.getByTestId("mobile-menu-clinic-status");
    await expect(mobileStatus).toBeVisible();
    await expect(mobileStatus).toContainText("진료 중");
    await expect(mobileStatus).toHaveAttribute("href", "/contact#clinic-hours");
    await mobileStatus.click();

    await expect(page).toHaveURL(/\/contact#clinic-hours$/);
    await expect(page.getByTestId("contact-clinic-status")).toHaveCount(0);
    await expect(page.getByTestId("header-status-trigger")).toContainText("진료 중");
    await expect(page.getByTestId("contact-booking-priority-badge")).toHaveCount(0);
    await expect(page.getByTestId("contact-booking-phone-hint")).toContainText("예약을 도와드리겠습니다");
    await expect(page.getByTestId("contact-phone-status-hint")).toContainText("당일 진료·닫힌 시간대도 전화 예약 가능");

    const todayRow = page.locator('#clinic-hours li[data-today="true"]');
    await expect(todayRow).toHaveCount(1);
    await expect(todayRow).toContainText("월요일");
    await expect(todayRow).toContainText("오늘");
    await expect(todayRow).toContainText("09:30 - 18:30");
  });

  test("점심시간에는 점심시간 배지·네이버 예약 강조·CTA 배너 안내를 표시한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-07T13:20:00+09:00") }); // 월요일 점심시간
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/contact");

    await expect(page.getByTestId("header-status-trigger")).toContainText("점심시간");
    await expect(page.getByTestId("contact-booking-priority-badge")).toBeVisible();
    await expect(page.getByTestId("contact-booking-phone-hint")).toContainText("전화로 예약을 도와드리겠습니다.");
    await expect(page.getByTestId("contact-phone-status-hint")).toContainText("현재 점심시간 · 오후 2:00 진료 재개");

    await page.getByTestId("header-status-trigger").click();
    const popover = page.getByTestId("header-status-popover");
    await expect(popover.getByTestId("header-status-week")).toBeVisible();
    await expect(popover.locator('[data-day="수"]')).toHaveAttribute("data-closed", "true");
    await expect(popover.locator('[data-day="일"]')).toHaveAttribute("data-closed", "true");
    await expect(popover.getByRole("link", { name: /전체 진료시간/ })).toHaveCount(0);
    await page.keyboard.press("Escape");

    await page.goto("/treatments/implant");
    const ctaNote = page.getByTestId("cta-banner-clinic-status");
    await expect(ctaNote).toContainText("점심시간");
    await expect(ctaNote).toContainText("네이버 예약은 24시간 가능합니다");
  });

  test("오전 9시~9시 30분에는 준비 중 상태와 진료 시작 시각을 표시한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-07T09:05:00+09:00") }); // 월요일 오전 9:05
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/contact");

    await expect(page.getByTestId("header-status-trigger")).toContainText("준비 중");
    await expect(page.getByTestId("contact-booking-priority-badge")).toBeVisible();
    await expect(page.getByTestId("contact-phone-status-hint")).toContainText("현재 준비 중 · 오늘 오전 9:30 진료 시작");
    await expect(page.getByTestId("contact-phone-status-hint")).not.toContainText("전화 예약 가능");
  });

  test("화요일 야간진료에는 야간진료 배지와 푸터 오늘 요일 강조를 표시한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-08T19:00:00+09:00") }); // 화요일 19:00
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    await expect(page.getByTestId("hero-clinic-status")).toContainText("야간진료 중");
    await expect(page.getByTestId("footer-clinic-status")).toContainText("야간진료 중");
    const footerToday = page.locator('footer li[data-today="true"]');
    await expect(footerToday).toHaveCount(1);
    await expect(footerToday).toContainText("화요일");
  });

  test("마감 30분 전에는 곧 마감 상태를 표시한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-07T18:10:00+09:00") }); // 월요일 18:10
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/contact");

    await expect(page.getByTestId("header-status-trigger")).toContainText("곧 마감");
    await expect(page.getByTestId("contact-phone-status-hint")).toContainText("방문 전 전화 확인");
  });

  test("수요일 정기 휴진에는 정기 휴진과 다음 진료 시작 시각을 안내한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-09T11:00:00+09:00") }); // 수요일
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/");

    const heroStatus = page.getByTestId("hero-clinic-status");
    await expect(heroStatus).toBeVisible();
    await expect(heroStatus).toContainText("정기 휴진");
    await expect(heroStatus).toContainText("수요일 · 내일 오전 9:30 진료 시작");
  });

  test("법정 공휴일에는 공휴일 휴진을 표시하고 팝오버에서 점심시간을 숨기며 키보드로 닫힌다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-25T11:00:00+09:00") }); // 성탄절(금)
    await page.setViewportSize({ width: 1024, height: 800 });
    await page.goto("/");

    await expect(page.getByTestId("hero-clinic-status")).toContainText("공휴일 휴진");
    await expect(page.getByTestId("hero-clinic-status")).toContainText("성탄절");

    const trigger = page.getByTestId("header-status-trigger");
    await expect(trigger).toHaveAttribute("tabindex", "-1");
    await page.evaluate(() => window.scrollTo(0, 620));
    await expect(trigger).not.toHaveAttribute("tabindex", "-1");
    await expect(trigger).toBeVisible();
    await expect(trigger).toContainText("공휴일 휴진");
    await trigger.click();

    const popover = page.getByTestId("header-status-popover");
    await expect(popover).toBeVisible();
    await expect(popover).toContainText("성탄절");
    await expect(popover).not.toContainText("점심시간");
    await expect(popover.locator('[data-day="금"]')).toHaveAttribute("data-closed", "true");
    await expect(popover.locator('[data-day="금"]')).toHaveAttribute("data-today", "true");
    await expect(popover.getByRole("link", { name: "전체 진료시간 · 예약 문의" })).toHaveAttribute("href", "/contact");

    await page.keyboard.press("Escape");
    await expect(popover).toHaveCount(0);
    await expect(trigger).toBeFocused();

    await page.goto("/contact");
    const holidayRow = page.locator('#clinic-hours li[data-today="true"]');
    await expect(holidayRow).toContainText("금요일");
    await expect(holidayRow).toContainText("성탄절 휴진");
    await expect(holidayRow).not.toContainText("09:30 - 18:30");
  });

  test("병원 소개 페이지에서도 실시간 진료 상태와 토요일 점심 없는 진료를 안내한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-12T11:30:00+09:00") }); // 토요일 오전
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/about");

    await expect(page.getByTestId("header-status-trigger")).toContainText("진료 중");
    await expect(page.locator('#clinic-hours li[data-today="true"]')).toContainText("토요일");

    await page.getByTestId("header-status-trigger").click();
    const popover = page.getByTestId("header-status-popover");
    await expect(popover).toContainText("점심시간 없이 진료");
    await expect(popover.locator('[data-day="토"]')).toHaveAttribute("data-today", "true");
    await expect(popover.getByRole("link", { name: "전체 진료시간 · 예약 문의" })).toHaveAttribute("href", "/contact");

    await page.goto("/treatments/implant");
    await expect(page.getByTestId("cta-banner-clinic-status")).toContainText("당일 진료·상담 전화 가능합니다");
  });

  test("긴급 공지의 statusOverride로 공개 진료 상태를 즉시 임시 휴진 또는 숨김으로 전환한다", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-12-07T10:30:00+09:00") }); // 평일 진료 중 시간
    await page.route("**/api/emergency-notice", (route) =>
      route.fulfill({
        json: {
          notice: {
            message: "오늘 사정상 임시 휴진합니다.",
            expiresAt: "2026-12-07T23:59:00+09:00",
            statusOverride: "closed",
          },
        },
      }),
    );
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/contact");

    await expect(page.getByRole("complementary", { name: "진료 안내" })).toContainText("오늘 사정상 임시 휴진합니다.");
    await expect(page.getByTestId("header-status-trigger")).toContainText("임시 휴진");
    await expect(page.locator('#clinic-hours li[data-today="true"]')).toContainText("임시 휴진");
    await expect(page.getByTestId("contact-booking-priority-badge")).toBeVisible();

    await page.unroute("**/api/emergency-notice");
    await page.route("**/api/emergency-notice", (route) =>
      route.fulfill({
        json: {
          notice: {
            message: "오늘 점심시간이 임시 변경되었습니다.",
            expiresAt: "2026-12-07T15:00:00+09:00",
            statusOverride: "hide",
          },
        },
      }),
    );
    await page.goto("/");
    await expect(page.getByRole("complementary", { name: "진료 안내" })).toContainText("점심시간이 임시 변경되었습니다.");
    await expect(page.getByTestId("hero-clinic-status")).toHaveCount(0);
    await expect(page.getByTestId("header-status-trigger")).toHaveCount(0);
  });
});
