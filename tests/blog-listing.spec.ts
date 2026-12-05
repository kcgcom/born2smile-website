import { expect, test } from "./helpers/hydrated-test";

test.describe("건강칼럼 목록 필터와 URL 상태", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
  });

  test("좁은 화면에서 선택한 카테고리가 보이고 공개 카드에는 내부 유형 태그가 없다", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 900 });
    await page.goto("/blog");
    const search = page.getByRole("searchbox", { name: "건강칼럼 검색" });
    await expect(search).toBeVisible();
    await expect(page.getByRole("button", { name: "상세 필터" })).toHaveCount(0);

    const category = page.getByRole("button", { name: "건강상식", exact: true });
    await category.click();
    await expect(category).toHaveAttribute("aria-pressed", "true");
    await expect(category).toBeInViewport({ ratio: 1 });

    // 이 글은 내부 유형 태그가 붙어 있어 공개 카드에 태그가 노출되는 회귀를 확인할 수 있다.
    const title = "찬물 마시면 이가 시려요";
    await search.fill(title);
    const card = page.getByRole("article").filter({
      has: page.getByRole("link", { name: title, exact: true }),
    });
    await expect(card).toBeVisible();
    await expect(card.getByRole("button", { name: /공유하기$/ })).toBeVisible();
    await expect(card.getByText(/^증상\s*가이드$/)).toBeHidden();
  });

  test("공유 URL과 새로고침에서 카테고리와 검색어를 복원한다", async ({ page }) => {
    await page.goto("/blog?category=implant&q=수명");

    await expect(page.getByRole("button", { name: "임플란트", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("searchbox", { name: "건강칼럼 검색" })).toHaveValue("수명");

    const categoryButton = page.getByRole("button", { name: "임플란트", exact: true });
    const categoryScroller = page.locator('[aria-label="건강칼럼 카테고리"]');
    await expect.poll(async () => {
      const buttonBox = await categoryButton.boundingBox();
      const scrollerBox = await categoryScroller.boundingBox();
      if (!buttonBox || !scrollerBox) return false;
      return buttonBox.x >= scrollerBox.x && buttonBox.x + buttonBox.width <= scrollerBox.x + scrollerBox.width;
    }).toBe(true);

    await page.reload();
    await expect(page.getByRole("button", { name: "임플란트", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByRole("searchbox", { name: "건강칼럼 검색" })).toHaveValue("수명");
  });

  test("예전 태그 URL은 숨은 필터 없이 검색어·카테고리만 유지한다", async ({ page }) => {
    await page.goto("/blog?tag=생활습관&category=implant&q=수명");
    await expect(page).not.toHaveURL(/tag=/);
    await expect(page.getByRole("searchbox", { name: "건강칼럼 검색" })).toHaveValue("수명");
    await expect(page.getByRole("button", { name: "임플란트", exact: true })).toHaveAttribute("aria-pressed", "true");
    await page.reload();
    await expect(page).not.toHaveURL(/tag=/);
    await expect(page.getByRole("searchbox")).toHaveValue("수명");
  });

  test("검색어는 지연 반영되고 지우면 URL에서도 제거된다", async ({ page }) => {
    await page.clock.install();
    await page.goto("/blog");
    const search = page.getByRole("searchbox", { name: "건강칼럼 검색" });
    await page.clock.pauseAt((await page.evaluate(() => Date.now())) + 1000);

    await search.fill("임플란트 수명");
    await page.clock.runFor(50);
    expect(new URL(page.url()).searchParams.has("q")).toBe(false);
    await page.clock.resume();
    await expect(page).toHaveURL((url) => url.searchParams.get("q") === "임플란트 수명");

    await page.getByRole("button", { name: "검색어 지우기" }).click();
    await expect(search).toHaveValue("");
    await expect(page).toHaveURL((url) => !url.searchParams.has("q"));
  });

  test("뒤로 가기로 이전 카테고리 상태를 복원한다", async ({ page }) => {
    await page.goto("/blog");
    await page.getByRole("button", { name: "예방관리" }).click();
    await expect(page).toHaveURL(/category=prevention/);
    await page.getByRole("button", { name: "보철치료" }).click();
    await expect(page).toHaveURL(/category=prosthetics/);

    await page.goBack();
    await expect(page.getByRole("button", { name: "예방관리" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page).toHaveURL(/category=prevention/);
  });

  test("유효하지 않은 필터 값은 적용하지 않는다", async ({ page }) => {
    await page.goto("/blog?category=unknown&tag=unknown");

    await expect(page.getByRole("button", { name: "전체", exact: true })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page).not.toHaveURL(/tag=/);
    await expect(page.getByRole("button", { name: "상세 필터" })).toHaveCount(0);
  });
});

test.describe("건강칼럼 목록 복귀와 탐색 위치", () => {
  for (const width of [390, 1280]) {
    for (const returnMethod of ["back", "link"] as const) {
      test(`${width}px ${returnMethod}: 추가 로드한 글과 탐색 위치를 복원한다`, async ({ page }) => {
        await page.setViewportSize({ width, height: 844 });
        await page.emulateMedia({ reducedMotion: "reduce" });
        await page.goto("/blog?q=치");
        const cards = page.locator("main article");
        await expect(page.getByRole("searchbox")).toHaveValue("치");
        await page.getByLabel("추가 글 로딩 중").scrollIntoViewIfNeeded();
        await expect.poll(() => cards.count()).toBeGreaterThan(12);
        const link = cards.nth(14).locator("h2 a");
        await link.scrollIntoViewIfNeeded();
        const title = await link.innerText();
        const y = await page.evaluate(() => scrollY);
        const count = await cards.count();
        await link.click();
        await expect(page.locator("h1")).toHaveText(title);
        if (returnMethod === "back") await page.goBack();
        else await page.getByRole("link", { name: "칼럼 목록", exact: true }).click();
        await expect(page).toHaveURL(/\/blog\?q=/);
        await expect(page.getByRole("searchbox")).toHaveValue("치");
        await expect.poll(() => cards.count()).toBeGreaterThanOrEqual(count);
        await expect.poll(async () => Math.abs(await page.evaluate(() => scrollY) - y)).toBeLessThan(8);
        await expect(cards.nth(14).locator("h2 a")).toHaveText(title);
      });
    }
  }

  test("직접 진입한 글의 목록 링크는 해당 카테고리로 이동한다", async ({ page }) => {
    await page.goto("/blog/health-tips/teeth-sensitivity-causes");
    await page.getByRole("link", { name: "칼럼 목록", exact: true }).click();
    await expect(page).toHaveURL(/\/blog\/health-tips$/);
  });

  for (const filter of ["category=health-tips", `tag=${encodeURIComponent("증상가이드")}`]) {
    test(`${filter}: 하단 목록 링크로 검색과 필터를 함께 복원한다`, async ({ page }) => {
      await page.goto(`/blog?${filter}&q=치`);
      // URL 필터 적용 후의 첫 글을 고른다. SSR 기본 목록은 다른 순서일 수 있다.
      await expect(page.getByRole("searchbox")).toHaveValue("치");
      if (filter.startsWith("category")) {
        await expect(page.getByRole("button", { name: "건강상식", exact: true })).toHaveAttribute("aria-pressed", "true");
      } else {
        await expect(page).not.toHaveURL(/tag=/);
        await expect(page.getByRole("button", { name: "전체", exact: true })).toHaveAttribute("aria-pressed", "true");
      }
      const link = page.locator("main article h2 a").first();
      const title = await link.innerText();
      await link.click();
      await expect(page.locator("h1")).toHaveText(title);
      await page.getByRole("link", { name: "칼럼 목록으로", exact: true }).click();
      await expect(page.getByRole("searchbox")).toHaveValue("치");
      if (filter.startsWith("category")) {
        await expect(page.getByRole("button", { name: "건강상식", exact: true })).toHaveAttribute("aria-pressed", "true");
      } else {
        await expect(page).not.toHaveURL(/tag=/);
        await expect(page.getByRole("button", { name: "전체", exact: true })).toHaveAttribute("aria-pressed", "true");
        await expect(page.locator("#blog-tag-filters")).toHaveCount(0);
      }
    });
  }
});
