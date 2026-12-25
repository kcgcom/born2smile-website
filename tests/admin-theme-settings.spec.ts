import { expect, test } from "@playwright/test";
import { mockAdminSession } from "./helpers/admin-auth";

const INITIAL_THEME_CONFIG = {
  mode: "auto",
  forcedTheme: "winter-night",
  schedules: {
    "winter-night": {
      startMonth: 12,
      startDay: 15,
      endMonth: 12,
      endDay: 31,
    },
    "spring-blossom": {
      startMonth: 3,
      startDay: 25,
      endMonth: 4,
      endDay: 15,
    },
    "summer-ocean": {
      startMonth: 7,
      startDay: 20,
      endMonth: 8,
      endDay: 20,
    },
    "autumn-foliage": {
      startMonth: 10,
      startDay: 15,
      endMonth: 11,
      endDay: 10,
    },
  },
};

test("시즌 테마 설정 조회 실패 후 재시도하고 모드·기간을 변경해 저장한다", async ({ page }) => {
  await mockAdminSession(page, { email: "theme-test@example.invalid" });

  let failFirstGet = true;
  let storedConfig = structuredClone(INITIAL_THEME_CONFIG);
  const putPayloads: unknown[] = [];

  await page.route("**/api/admin/**", async (route) => {
    const url = new URL(route.request().url());
    const pathname = url.pathname;
    if (pathname.endsWith("/auth-check")) {
      return route.fulfill({ json: { ok: true, access: { isOwner: true } } });
    }
    if (pathname.endsWith("/site-config/theme")) {
      if (route.request().method() === "GET") {
        if (failFirstGet) {
          failFirstGet = false;
          return route.fulfill({ status: 503, json: { message: "테마 설정 조회 실패 테스트" } });
        }
        return route.fulfill({ json: { data: storedConfig } });
      }
      if (route.request().method() === "PUT") {
        const body = route.request().postDataJSON();
        putPayloads.push(body);
        storedConfig = body;
        return route.fulfill({ json: { data: { type: "theme", updated: true } } });
      }
    }
    return route.fulfill({ json: { data: {} } });
  });

  await page.goto("/admin/operations/settings/theme");

  // 1) 초기 오류 표시 및 재시도 복구
  const alert = page.getByRole("alert").filter({ hasText: "시즌 테마 조회 실패" });
  await expect(alert).toBeVisible();
  await expect(alert).toContainText("테마 설정 조회 실패 테스트");
  await alert.getByRole("button", { name: "다시 시도" }).click();
  await expect(alert).toHaveCount(0);

  // 2) 설정 세부 화면 탭 활성 상태 확인
  const settingsTabs = page.getByRole("navigation", { name: "설정 세부 화면", exact: true });
  await expect(settingsTabs.getByRole("link")).toHaveText(["병원 정보", "시즌 테마"]);
  await expect(settingsTabs.getByRole("link", { name: "시즌 테마", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );

  // 3) 미리보기 링크 확인
  await expect(page.getByRole("link", { name: /연말·성탄절 겨울 밤하늘 미리보기/ })).toHaveAttribute(
    "href",
    "/?theme-preview=winter-night",
  );
  await expect(page.getByRole("link", { name: /봄 벚꽃 미리보기/ })).toHaveAttribute(
    "href",
    "/?theme-preview=spring-blossom",
  );
  await expect(page.getByRole("link", { name: /한여름 바다 윤슬 미리보기/ })).toHaveAttribute(
    "href",
    "/?theme-preview=summer-ocean",
  );
  await expect(page.getByRole("link", { name: /만추 단풍·은행잎 미리보기/ })).toHaveAttribute(
    "href",
    "/?theme-preview=autumn-foliage",
  );
  await expect(page.getByRole("link", { name: /기본 테마 미리보기/ })).toHaveAttribute(
    "href",
    "/?theme-preview=default",
  );

  // 4) 기본 기간 상태에서는 복원 버튼이 숨겨져 있으며, 기간 수정 시 노출됨
  await expect(page.getByRole("button", { name: /기본 기간 복원/ })).toHaveCount(0);

  // 강제 활성 모드 전환(봄 벚꽃 선택) 및 기간 수정 후 저장
  await page.getByRole("radio", { name: /강제 활성/ }).check();
  await expect(page.getByLabel("강제 적용할 테마")).toBeVisible();
  await page.getByLabel("강제 적용할 테마").selectOption("spring-blossom");

  await page.getByLabel("연말·성탄절 겨울 밤하늘 시작 월").selectOption("11");
  await page.getByLabel("연말·성탄절 겨울 밤하늘 시작 일").selectOption("20");
  await expect(page.getByRole("button", { name: /기본 기간 복원/ })).toBeVisible();

  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => putPayloads.length).toBe(1);
  expect(putPayloads[0]).toEqual({
    mode: "force-active",
    forcedTheme: "spring-blossom",
    schedules: {
      "winter-night": {
        startMonth: 11,
        startDay: 20,
        endMonth: 12,
        endDay: 31,
      },
      "spring-blossom": {
        startMonth: 3,
        startDay: 25,
        endMonth: 4,
        endDay: 15,
      },
      "summer-ocean": {
        startMonth: 7,
        startDay: 20,
        endMonth: 8,
        endDay: 20,
      },
      "autumn-foliage": {
        startMonth: 10,
        startDay: 15,
        endMonth: 11,
        endDay: 10,
      },
    },
  });

  // 5) 강제 비활성 전환 후 기본 기간 복원 동작 확인
  await page.getByRole("radio", { name: /강제 비활성/ }).check();
  await page.getByRole("button", { name: /기본 기간 복원/ }).click();
  await expect(page.getByRole("button", { name: /기본 기간 복원/ })).toHaveCount(0);
  await page.getByRole("button", { name: "저장", exact: true }).click();
  await expect.poll(() => putPayloads.length).toBe(2);
  expect(putPayloads[1]).toEqual({
    mode: "force-off",
    forcedTheme: "spring-blossom",
    schedules: INITIAL_THEME_CONFIG.schedules,
  });
});

test("모바일(360px) 시즌 테마 관리 화면에서 가로 넘침이 없다", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 844 });
  await mockAdminSession(page, { email: "theme-mobile@example.invalid" });
  await page.route("**/api/admin/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/auth-check")) {
      return route.fulfill({ json: { ok: true, access: { isOwner: true } } });
    }
    if (pathname.endsWith("/site-config/theme")) {
      return route.fulfill({ json: { data: INITIAL_THEME_CONFIG } });
    }
    return route.fulfill({ json: { data: {} } });
  });

  await page.goto("/admin/operations/settings/theme");
  await expect(page.getByRole("heading", { name: "활성화 방식", exact: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
});

test("관리자 브라우저에서 홈페이지 테마 미리보기 쿼리가 즉시 적용되고 종료할 수 있다", async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on("pageerror", (error) => pageErrors.push(error));
  await mockAdminSession(page, { email: "theme-preview@example.invalid" });
  await page.route("**/api/admin/**", async (route) => {
    const pathname = new URL(route.request().url()).pathname;
    if (pathname.endsWith("/auth-check")) {
      return route.fulfill({ json: { ok: true, access: { isOwner: true } } });
    }
    return route.fulfill({ json: { data: {} } });
  });

  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/?theme-preview=winter-night");
  await expect(page.locator("html")).toHaveAttribute("data-season-theme", "winter-night");

  const previewBanner = page.getByRole("complementary", { name: "시즌 테마 미리보기" });
  await expect(previewBanner).toBeVisible();
  // 모바일에서도 1줄 초컴팩트 높이로 화면을 가리지 않음
  expect((await previewBanner.boundingBox())!.height).toBeLessThanOrEqual(64);

  const themeSelect = previewBanner.getByRole("combobox", { name: "미리보기 테마 선택" });
  await expect(themeSelect).toHaveValue("winter-night");
  expect((await themeSelect.boundingBox())!.height).toBeGreaterThanOrEqual(44);

  await themeSelect.selectOption("spring-blossom");
  await expect(page).toHaveURL("/?theme-preview=spring-blossom");
  await expect(page.locator("html")).toHaveAttribute("data-season-theme", "spring-blossom");
  await expect(page.locator('[data-season-slot="atmosphere"]')).toHaveAttribute(
    "data-season-theme-loaded",
    "spring-blossom",
  );

  await themeSelect.selectOption("summer-ocean");
  await expect(page).toHaveURL("/?theme-preview=summer-ocean");
  await expect(page.locator("html")).toHaveAttribute("data-season-theme", "summer-ocean");
  await expect(page.locator('[data-season-slot="atmosphere"]')).toHaveAttribute(
    "data-season-theme-loaded",
    "summer-ocean",
  );

  await themeSelect.selectOption("autumn-foliage");
  await expect(page).toHaveURL("/?theme-preview=autumn-foliage");
  await expect(page.locator("html")).toHaveAttribute("data-season-theme", "autumn-foliage");
  await expect(page.locator('[data-season-slot="atmosphere"]')).toHaveAttribute(
    "data-season-theme-loaded",
    "autumn-foliage",
  );

  // 접기/펼치기 동작 확인
  await previewBanner.getByRole("button", { name: "미리보기 바 접기" }).click();
  await expect(themeSelect).toHaveCount(0);
  await previewBanner.getByRole("button", { name: /시즌 테마 미리보기 펼치기/ }).click();
  await expect(themeSelect).toBeVisible();

  await themeSelect.selectOption("default");
  await expect(page).toHaveURL("/?theme-preview=default");
  await expect(page.locator("html")).not.toHaveAttribute("data-season-theme", /.+/);
  // 기본(평상시) 테마에서는 동적 테마 장식 DOM이 전혀 마운트되지 않아야 함
  await expect(page.locator('[data-season-slot="atmosphere"]')).toHaveCount(0);

  await previewBanner.getByRole("button", { name: "테마 미리보기 종료" }).click();
  await expect(page).toHaveURL("/");
  await expect(previewBanner).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});
