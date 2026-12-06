import { expect, test, type Page } from "@playwright/test";
import { mockAdminSession } from "./helpers/admin-auth";

const EDITOR = "/admin/content/posts/navigation-test";
const POST = { slug: "navigation-test", title: "원래 포스트 제목입니다", subtitle: "테스트용 부제입니다", excerpt: "테스트용 요약문입니다. 충분한 길이의 요약을 사용합니다.", category: "prosthetics", tags: [], date: "2026-11-12", published: false, blocks: [{ type: "paragraph", text: "테스트용 본문입니다. 충분한 길이의 본문을 사용합니다." }] };

async function openEditor(page: Page, failSave = false, blocks = POST.blocks) {
  await mockAdminSession(page, { email: "citation-test@example.invalid" });
  let stored = { ...POST, blocks };
  const writes: typeof POST[] = [];
  await page.route("**/api/admin/**", async route => {
    const path = new URL(route.request().url()).pathname;
    let data: unknown = [];
    if (path.endsWith("auth-check")) return route.fulfill({ json: { ok: true, access: { isOwner: true, permissions: ["operations", "content", "staff"] } } });
    if (path === "/api/admin/blog-posts/navigation-test") {
      if (route.request().method() === "PUT") {
        writes.push(route.request().postDataJSON());
        if (failSave) return route.fulfill({ status: 500, json: { message: "테스트 저장 실패" } });
        stored = { ...stored, ...route.request().postDataJSON() };
        return route.fulfill({ json: { data: { slug: stored.slug } } });
      }
      data = stored;
    } else if (path.endsWith("/blog-posts")) data = [stored];
    else if (path.endsWith("/blog-feedback")) data = { feedback: {}, totalResponses: 0 };
    else if (path.endsWith("/schedule")) data = { publishDays: [1, 3, 5] };
    return route.fulfill({ json: { data } });
  });
  await page.goto(EDITOR);
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue(POST.title);
  return writes;
}

test("초안 목록은 바로 발행하지 않고 검토 화면으로 연결한다", async ({ page }) => {
  const writes = await openEditor(page);
  await page.getByRole("link", { name: "포스트 목록", exact: true }).click();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: POST.title, exact: true }) });
  await row.getByRole("button", { name: "상세", exact: true }).click();
  await expect(row.getByRole("button", { name: `${POST.title} 발행`, exact: true })).toHaveCount(0);
  await row.getByRole("button", { name: `${POST.title} 검토·발행`, exact: true }).click();
  await expect(page).toHaveURL(EDITOR);
  await expect(page.getByRole("region", { name: "저장된 발행 상태" })).toContainText("아직 공개되지 않은 글");
  expect(writes).toHaveLength(0);
});

for (const width of [360, 390]) {
  test(`${width}px 포스트 목록은 제목과 터치 영역을 확보하고 검색 상태로 복귀한다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    const writes = await openEditor(page);
    await page.getByRole("link", { name: "포스트 목록", exact: true }).click();
    const row = page.getByRole("listitem").filter({ has: page.getByRole("link", { name: POST.title, exact: true }) });
    const edit = row.getByRole("button", { name: `${POST.title} 검토·발행`, exact: true });
    const filter = page.getByRole("button", { name: /^필터/ });
    await expect(edit).toBeInViewport({ ratio: 1 });
    await expect(page.getByRole("combobox", { name: "카테고리 필터" })).toBeHidden();
    await page.getByRole("searchbox").fill("원래");
    await filter.click();
    await page.getByRole("combobox", { name: "카테고리 필터" }).selectOption("prosthetics");
    await page.getByRole("combobox", { name: "상태 필터" }).selectOption("draft");
    await page.getByRole("combobox", { name: "정렬", exact: true }).selectOption("oldest");
    const title = await row.getByRole("link", { name: POST.title, exact: true }).boundingBox();
    const card = await row.boundingBox();
    expect(title!.width).toBeGreaterThan(card!.width * 0.8);
    for (const button of await row.getByRole("button").all()) expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    await edit.click();
    await expect(page).toHaveURL(/list=/);
    await page.getByRole("link", { name: "포스트 목록", exact: true }).click();
    await expect(page.getByRole("searchbox")).toHaveValue("원래");
    await expect(filter).toHaveText(/2/);
    await filter.click();
    await expect(page.getByRole("combobox", { name: "카테고리 필터" })).toHaveValue("prosthetics");
    await expect(page.getByRole("combobox", { name: "상태 필터" })).toHaveValue("draft");
    await expect(page.getByRole("combobox", { name: "정렬", exact: true })).toHaveValue("oldest");
    await page.reload();
    await expect(page.getByRole("searchbox")).toHaveValue("원래");
    await filter.click();
    await page.getByRole("button", { name: "초기화", exact: true }).click();
    await expect(page.getByRole("searchbox")).toHaveValue("");
    await expect(page.getByRole("combobox", { name: "상태 필터" })).toHaveValue("all");
    expect(writes).toHaveLength(0);
  });
}

test("웹훅 실패 시 포스트 목록 상단에 블로그 캐시 갱신 경고를 표시하고 실패와 재시도 성공을 안내한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditor(page);
  let fail = true;
  let webhookFailedCount = 1;
  await page.route("**/api/admin/revalidate", route => {
    if (route.request().method() === "GET") {
      return route.fulfill({
        json: {
          data: {
            webhookHealth: {
              available: true,
              lookbackHours: 24,
              pgNetAvailable: true,
              blogTriggerActive: true,
              siteConfigTriggerActive: true,
              triggersActive: true,
              totalCount: 2,
              failedCount: webhookFailedCount,
              lastSuccessAt: "2026-12-06T00:00:00Z",
              lastFailureAt: webhookFailedCount > 0 ? "2026-12-06T01:00:00Z" : null,
              lastFailureStatus: webhookFailedCount > 0 ? 500 : null,
              lastFailureTimedOut: false,
              checkedAt: "2026-12-06T02:00:00Z",
            },
          },
        },
      });
    }
    if (!fail) webhookFailedCount = 0;
    return route.fulfill({ status: fail ? 503 : 200, json: fail ? { message: "테스트 갱신 실패" } : { data: {} } });
  });
  await page.getByRole("link", { name: "포스트 목록", exact: true }).click();
  const refresh = page.getByRole("button", { name: "블로그 캐시 갱신", exact: true });
  await expect(refresh).toBeVisible();
  const refreshBox = await refresh.boundingBox();
  expect(refreshBox!.y).toBeLessThan(844);
  expect(refreshBox!.height).toBeGreaterThanOrEqual(44);
  await refresh.click();
  await expect(page.getByRole("alert").filter({ hasText: "캐시 갱신 실패" })).toBeVisible();
  fail = false;
  await refresh.click();
  await expect(page.getByRole("status").filter({ hasText: "블로그 캐시를 갱신했습니다" })).toBeVisible();
  await expect(refresh).toHaveCount(0);
});

test("발행 확인창은 저장할 제목을 표시하고 Escape로 입력을 보존한다", async ({ page }) => {
  const writes = await openEditor(page);
  await page.getByRole("textbox", { name: /^제목/ }).fill("검토한 뒤 발행할 새 제목");
  const publish = page.getByRole("button", { name: "저장 후 발행", exact: true });
  await publish.click();
  const dialog = page.getByRole("dialog", { name: "발행", exact: true });
  await expect(dialog).toContainText("검토한 뒤 발행할 새 제목");
  await dialog.getByRole("radio", { name: /즉시 발행/ }).check();
  await expect(dialog.getByRole("status")).toContainText("즉시 공개");
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(publish).toBeFocused();
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("검토한 뒤 발행할 새 제목");
  expect(writes).toHaveLength(0);
});

test("페이지 편집기에서 Escape는 입력을 유지한다", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("textbox", { name: /^제목/ }).fill("저장하지 않은 새 제목");
  await page.keyboard.press("Escape");
  // Give a mistakenly triggered router.push time to finish.
  await page.waitForTimeout(1000);
  await expect(page).toHaveURL(EDITOR);
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("저장하지 않은 새 제목");
});

for (const target of ["닫기", "취소", "포스트 목록", "홈", "미리보기"] as const) {
  test(`미저장 상태에서 ${target} 이탈을 취소하면 입력을 유지한다`, async ({ page }) => {
    await openEditor(page);
    await page.getByRole("textbox", { name: /^제목/ }).fill("저장하지 않은 새 제목");
    const dialogPromise = page.waitForEvent("dialog");
    const action = target === "닫기" || target === "취소"
      ? page.getByRole("button", { name: target, exact: true })
      : target === "홈"
        ? page.getByRole("navigation", { name: "관리자 메뉴", exact: true }).getByRole("link", { name: "홈", exact: true })
        : page.getByRole("link", { name: target, exact: true });
    const click = action.click();
    const dialog = await dialogPromise;
    expect(dialog.message()).toContain("저장하지 않은 변경사항");
    await dialog.dismiss();
    await click;
    await expect(page).toHaveURL(EDITOR);
    await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("저장하지 않은 새 제목");
  });
}

test("뒤로가기 후 재진입하면 같은 탭의 미저장 입력을 복구한다", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("link", { name: "포스트 목록", exact: true }).click();
  await expect(page).toHaveURL("/admin/content/posts");
  await page.goBack();
  await page.getByRole("textbox", { name: /^제목/ }).fill("뒤로가기 후 복구할 제목");
  await page.goForward();
  await expect(page).toHaveURL("/admin/content/posts");
  await page.goBack();
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("뒤로가기 후 복구할 제목");
  await expect(page.getByText(/미저장 내용을 복구했습니다/)).toBeVisible();
});

test("저장 성공 후에는 이탈 확인이 필요하지 않다", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("textbox", { name: /^제목/ }).fill("저장한 새 포스트 제목");
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByText("초안을 저장했습니다.", { exact: true })).toBeVisible();
  page.on("dialog", dialog => { throw new Error(`저장 후 불필요한 확인: ${dialog.message()}`); });
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page).toHaveURL("/admin/content/posts");
});

test("저장 실패 후에는 이탈 보호를 유지한다", async ({ page }) => {
  await openEditor(page, true);
  await page.getByRole("textbox", { name: /^제목/ }).fill("저장 실패한 포스트 제목");
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByText("테스트 저장 실패", { exact: true })).toBeVisible();
  const dialogPromise = page.waitForEvent("dialog");
  const click = page.getByRole("button", { name: "닫기", exact: true }).click();
  await (await dialogPromise).dismiss();
  await click;
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("저장 실패한 포스트 제목");
});

test("새로고침을 취소하면 작성 중인 입력이 유지된다", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("textbox", { name: /^제목/ }).fill("새로고침에서 보호할 제목");
  const dialogPromise = page.waitForEvent("dialog");
  const reload = page.reload({ timeout: 2000 }).catch(() => null);
  const dialog = await dialogPromise;
  expect(dialog.type()).toBe("beforeunload");
  await dialog.dismiss();
  await reload;
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("새로고침에서 보호할 제목");
});

test("모바일에서도 이탈 확인 후 돌아오면 초안을 복구한다", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openEditor(page);
  await page.getByRole("textbox", { name: /^제목/ }).fill("모바일에서 작성한 제목");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "닫기", exact: true }).click();
  await expect(page).toHaveURL("/admin/content/posts");
  await page.goBack();
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("모바일에서 작성한 제목");
});

test("입력을 원래 값으로 되돌리면 이탈 확인을 해제한다", async ({ page }) => {
  await openEditor(page);
  await page.getByRole("textbox", { name: /^제목/ }).fill("되돌리기 전 변경값");
  await page.getByRole("textbox", { name: /^제목/ }).fill(POST.title);
  page.on("dialog", dialog => { throw new Error(`원복 후 불필요한 확인: ${dialog.message()}`); });
  await page.getByRole("link", { name: "포스트 목록", exact: true }).click();
  await expect(page).toHaveURL("/admin/content/posts");
});

for (const publishMode of ["immediate", "custom"] as const) {
  test(`${publishMode} 발행 후 재저장해도 발행 상태와 날짜를 유지한다`, async ({ page }) => {
    const writes = await openEditor(page);
    await page.getByRole("textbox", { name: /^제목/ }).fill("발행할 때 함께 저장한 제목");
    await page.getByRole("button", { name: "저장 후 발행", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "발행", exact: true });
    await expect(dialog.getByText("발행할 때 함께 저장한 제목", { exact: true })).toBeVisible();
    if (publishMode === "immediate") {
      await dialog.getByRole("radio", { name: /즉시 발행/ }).check();
    } else {
      await dialog.getByRole("radio", { name: /날짜 직접 선택/ }).check();
      await dialog.locator('input[type="date"]').fill("2099-12-20");
    }
    await dialog.getByRole("button", { name: publishMode === "immediate" ? "즉시 발행" : "발행 예약", exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const publication = page.getByRole("region", { name: "저장된 발행 상태" });
    await expect(publication).toContainText(publishMode === "immediate" ? "공개 중" : "발행 예약");
    if (publishMode === "immediate") {
      await expect(page.getByRole("link", { name: "포스트 성과", exact: true })).toHaveAttribute("href", "/admin/content/posts?performance=navigation-test");
    } else {
      await expect(publication).toContainText("2099-12-20");
      await expect(page.getByRole("link", { name: "공개 페이지 (새 창)", exact: true })).toHaveCount(0);
    }
    expect(writes[0].published).toBe(true);
    if (publishMode === "custom") expect(writes[0].date).toBe("2099-12-20");
    await expect(page.getByRole("button", { name: "변경사항 저장", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "저장 후 발행", exact: true })).toHaveCount(0);
    await expect(page.getByLabel(/^발행일/)).toHaveValue(writes[0].date);
    await expect(page.getByRole("textbox", { name: /^슬러그/ })).toHaveAttribute("readonly", "");
    await expect(page.getByText("저장하지 않은 변경사항이 있습니다.", { exact: true })).toHaveCount(0);
    expect(await page.evaluate(() => sessionStorage.getItem("born2smile-editor-recovery:navigation-test"))).toBeNull();
    await page.getByRole("textbox", { name: /^제목/ }).fill("발행 후 추가로 수정한 제목");
    await page.getByRole("button", { name: "변경사항 저장", exact: true }).click();
    await expect(page.getByText("발행된 글을 수정했습니다.", { exact: true })).toBeVisible();
    expect(writes[1]).toMatchObject({ published: true, date: writes[0].date, title: "발행 후 추가로 수정한 제목" });
  });
}

for (const outcome of ["cancel", "error"] as const) {
  test(`발행 ${outcome} 후 초안 입력과 미저장 상태를 유지한다`, async ({ page }) => {
    const writes = await openEditor(page, outcome === "error");
    await page.getByRole("textbox", { name: /^제목/ }).fill("실패하거나 취소해도 남을 제목");
    await page.getByRole("button", { name: "저장 후 발행", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "발행", exact: true });
    if (outcome === "error") {
      await dialog.getByRole("radio", { name: /즉시 발행/ }).check();
      await dialog.getByRole("button", { name: "즉시 발행", exact: true }).click();
      await expect(dialog.getByText("테스트 저장 실패", { exact: true })).toBeVisible();
    }
    await dialog.getByRole("button", { name: "취소", exact: true }).click();
    expect(writes).toHaveLength(outcome === "error" ? 1 : 0);
    await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("실패하거나 취소해도 남을 제목");
    await expect(page.getByRole("button", { name: "초안 저장", exact: true })).toBeVisible();
    await expect(page.getByLabel(/^발행일/)).toHaveCount(0);
    await expect(page.getByText("저장하지 않은 변경사항이 있습니다.", { exact: true })).toBeVisible();
  });
}

test("발행 창을 연 뒤 추가한 입력은 보존하고 미저장으로 남긴다", async ({ page }) => {
  const writes = await openEditor(page);
  await page.getByRole("textbox", { name: /^제목/ }).fill("발행 요청에 포함할 제목");
  await page.getByRole("button", { name: "저장 후 발행", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "발행", exact: true });
  // Simulate a later input while the submitted snapshot is pending.
  await page.getByRole("textbox", { name: /^제목/ }).fill("발행 요청 이후 추가한 제목", { force: true });
  await dialog.getByRole("radio", { name: /즉시 발행/ }).check();
  await dialog.getByRole("button", { name: "즉시 발행", exact: true }).click();
  await expect(dialog).toHaveCount(0);
  expect(writes[0].title).toBe("발행 요청에 포함할 제목");
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("발행 요청 이후 추가한 제목");
  await expect(page.getByText("저장하지 않은 변경사항이 있습니다.", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "변경사항 저장", exact: true }).click();
  await expect(page.getByText("발행된 글을 수정했습니다.", { exact: true })).toBeVisible();
  expect(writes[1]).toMatchObject({ published: true, date: writes[0].date, title: "발행 요청 이후 추가한 제목" });
});

const RECOVERY_KEY = "born2smile-editor-recovery:navigation-test";
async function seedConflict(page: Page) {
  await openEditor(page);
  const raw = JSON.stringify({ baseline: JSON.stringify({ ...POST, title: "이전 원본 제목" }), form: { ...POST, title: "복구할 미저장 제목" } });
  await page.evaluate(({ key, value }) => sessionStorage.setItem(key, value), { key: RECOVERY_KEY, value: raw });
  await page.reload();
  await expect(page.getByRole("button", { name: "이전 입력 복구", exact: true })).toBeVisible();
  return raw;
}

test("원본이 달라진 복구본은 재진입해도 보존하며 명시적으로 복구한다", async ({ page }) => {
  const raw = await seedConflict(page);
  await expect(page.getByRole("textbox", { name: /^제목/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: "초안 저장", exact: true })).toBeDisabled();
  await page.reload();
  await expect(page.getByRole("button", { name: "이전 입력 복구", exact: true })).toBeVisible();
  expect(await page.evaluate(key => sessionStorage.getItem(key), RECOVERY_KEY)).toBe(raw);
  await page.getByRole("button", { name: "이전 입력 복구", exact: true }).click();
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue("복구할 미저장 제목");
  await expect(page.getByRole("textbox", { name: /^제목/ })).toBeEnabled();
  await page.getByRole("button", { name: "초안 저장", exact: true }).click();
  await expect(page.getByText("초안을 저장했습니다.", { exact: true })).toBeVisible();
  expect(await page.evaluate(key => sessionStorage.getItem(key), RECOVERY_KEY)).toBeNull();
});

test("복구본 삭제는 확인 후에만 수행하고 현재 원본을 유지한다", async ({ page }) => {
  const raw = await seedConflict(page);
  page.once("dialog", dialog => dialog.dismiss());
  await page.getByRole("button", { name: "이전 입력 삭제", exact: true }).click();
  expect(await page.evaluate(key => sessionStorage.getItem(key), RECOVERY_KEY)).toBe(raw);
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "이전 입력 삭제", exact: true }).click();
  await expect(page.getByRole("textbox", { name: /^제목/ })).toBeEnabled();
  await expect(page.getByRole("textbox", { name: /^제목/ })).toHaveValue(POST.title);
  expect(await page.evaluate(key => sessionStorage.getItem(key), RECOVERY_KEY)).toBeNull();
});

for (const width of [1280, 390]) {
  test(`${width}px 긴 글의 저장 버튼은 스크롤 중에도 보이고 첫 오류로 이동한다`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 844 });
    const writes = await openEditor(page, false, Array.from({ length: 20 }, () => ({ ...POST.blocks[0] })));
    const title = page.getByRole("textbox", { name: /^제목/ });
    await title.fill("짧음");
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight / 2));
    const actions = page.getByRole("group", { name: "포스트 저장", exact: true });
    await expect(actions).toBeInViewport();
    const save = actions.getByRole("button", { name: "초안 저장", exact: true });
    await expect(save).toBeInViewport();
    await save.click();
    await expect(title).toBeFocused();
    await expect(title).toHaveAttribute("aria-invalid", "true");
    await expect(title).toBeInViewport();
    await expect(actions.getByRole("alert")).toContainText("1개");
    expect(writes).toHaveLength(0);
    await page.screenshot({ path: testInfo.outputPath(`editor-${width}.png`) });
    await title.fill(POST.title);
    const paragraph = page.getByRole("textbox", { name: "블록 20 문단 텍스트", exact: true });
    await paragraph.fill("짧은 본문");
    await page.evaluate(() => window.scrollTo(0, 700));
    await save.click();
    await expect(paragraph).toBeFocused();
    await expect(paragraph).toBeInViewport();
    await expect(actions).toBeInViewport();
    expect(writes).toHaveLength(0);
  });
}

test("읽을 수 없는 복구본도 자동 삭제하지 않고 편집을 차단한다", async ({ page }) => {
  await openEditor(page);
  const raw = "{invalid-json";
  await page.evaluate(({ key, raw }) => sessionStorage.setItem(key, raw), { key: RECOVERY_KEY, raw });
  await page.reload();
  await expect(page.getByText(/보관된 이전 입력을 읽을 수 없습니다/)).toBeVisible();
  await expect(page.getByRole("button", { name: "이전 입력 복구", exact: true })).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: /^제목/ })).toBeDisabled();
  expect(await page.evaluate(key => sessionStorage.getItem(key), RECOVERY_KEY)).toBe(raw);
});

for (const failSchedule of [false, true]) {
  test(`발행 추천은 ${failSchedule ? "조회 실패를 표시하고 예약을 차단" : "KST 기준으로 점유된 날짜를 건너뜀"}`, async ({ page }) => {
    await page.clock.setFixedTime(new Date("2026-11-12T01:00:00+09:00"));
    await mockAdminSession(page, { email: "schedule-test@example.invalid" });
    await page.route("**/api/admin/**", (route) => {
      const pathname = new URL(route.request().url()).pathname;
      if (route.request().method() !== "GET") return route.fulfill({ status: 403, json: { message: "테스트 저장 차단" } });
      if (pathname.endsWith("/blog-feedback")) return route.fulfill({ json: { data: { feedback: {}, totalResponses: 0 } } });
      if (pathname.endsWith("/auth-check")) return route.fulfill({ json: { ok: true, access: { isOwner: true, permissions: ["operations", "content", "staff"] } } });
      if (pathname.endsWith("/site-config/schedule")) return route.fulfill({ status: failSchedule ? 503 : 200, json: failSchedule ? { message: "일정 조회 실패" } : { data: { publishDays: [1, 3, 5] } } });
      if (pathname === "/api/admin/blog-posts/schedule-test") return route.fulfill({ json: { data: {
        slug: "schedule-test", title: "일정 검사 원고", subtitle: "일정 추천을 확인하는 테스트 원고입니다", excerpt: "발행 추천 날짜와 일정 조회 실패 시의 동작을 확인하는 원고입니다.",
        category: "prevention", tags: [], date: "2026-11-12", published: false,
        blocks: [{ type: "paragraph", text: "발행 전 내용을 검토하고 추천 날짜를 확인하기 위한 테스트 본문입니다." }],
      } } });
      if (pathname === "/api/admin/content-revisions") return route.fulfill({ json: { data: [] } });
      if (pathname.endsWith("/blog-posts")) return route.fulfill({ json: { data: [
        { slug: "schedule-test", title: "일정 검사 원고", subtitle: "", excerpt: "", category: "prevention", tags: [], date: "2026-11-12", published: false, readTime: "1분" },
        { slug: "occupied-date", title: "예약된 글", subtitle: "", excerpt: "", category: "prevention", tags: [], date: "2026-11-13", published: true, readTime: "1분" },
      ] } });
      return route.fulfill({ json: { data: {} } });
    });
    await page.goto("/admin/content/posts");
    await page.locator("li").filter({ has: page.getByRole("link", { name: "일정 검사 원고", exact: true }) }).getByRole("button", { name: "상세", exact: true }).click();
    await page.getByRole("button", { name: "일정 검사 원고 검토·발행", exact: true }).click();
    await expect(page).toHaveURL("/admin/content/posts/schedule-test");
    await page.getByRole("button", { name: "저장 후 발행", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "발행", exact: true });
    if (failSchedule) {
      await expect(dialog.getByText(/발행 일정을 확인할 수 없습니다/)).toBeVisible();
      await expect(dialog.getByRole("button", { name: "발행 예약", exact: true })).toBeDisabled();
      await dialog.getByRole("radio", { name: /즉시 발행/ }).check();
      await expect(dialog.getByRole("button", { name: "즉시 발행", exact: true })).toBeEnabled();
    } else {
      await expect(dialog.getByText("추천 날짜: 2026-11-16")).toBeVisible();
      await expect(dialog.getByRole("button", { name: "발행 예약", exact: true })).toBeEnabled();
    }
  });
}
