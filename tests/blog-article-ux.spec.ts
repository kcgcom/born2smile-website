import { expect, test } from "./helpers/hydrated-test";
import { computeHeadingIds, getHeadingList } from "../components/blog/BlogPostRenderer";
import type { BlogBlock } from "../lib/blog/types";
import { BLOG_POSTS_SNAPSHOT } from "../lib/blog/generated/posts-snapshot";

const ARTICLE = "/blog/prosthetics/swallowed-dental-prosthesis-what-to-do";
const SENSITIVITY_ARTICLE = "/blog/restorative/cold-sensitivity-after-cavity-treatment";

test("비교표는 모바일에서 상황별로 읽히고 데스크톱에서는 열을 유지한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.goto(SENSITIVITY_ARTICLE);

  const table = page.locator("[data-blog-reading-root] table");
  const comparison = table.locator("..");
  const mobileRows = comparison.locator("dl");
  await expect(table).toBeHidden();
  await expect(mobileRows.first()).toBeVisible();
  await expect(mobileRows.first().locator("dt")).toHaveText(["상황", "느낌", "이렇게 해보세요"]);
  expect(await comparison.evaluate((element) => element.scrollWidth)).toBeLessThanOrEqual(
    await comparison.evaluate((element) => element.clientWidth),
  );

  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(mobileRows.first()).toBeHidden();
  await expect(table.getByRole("columnheader")).toHaveText(["상황", "느낌", "이렇게 해보세요"]);
  expect(await mobileRows.locator("dd").allTextContents()).toEqual(await table.getByRole("cell").allTextContents());
});

test.describe("블로그 목차", () => {
  test("서버가 보낸 목차는 JS 실행 전부터 데스크톱에서 펼쳐진다", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 1280, height: 720 } });
    try {
      const page = await context.newPage();
      await page.goto(ARTICLE);
      const toc = page.getByRole("navigation", { name: "목차" });
      await expect(toc.getByRole("list")).toBeVisible();
      await expect(toc.getByRole("button")).toHaveCount(0);
      await page.setViewportSize({ width: 375, height: 812 });
      await expect(toc.locator("ol")).toBeHidden();
      await expect(toc.getByRole("button", { name: "목차" })).toHaveAttribute("aria-expanded", "false");
    } finally {
      await context.close();
    }
  });

  test("모바일 목차 키보드 토글과 화면 크기 전환을 유지한다", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(ARTICLE);
    const toc = page.getByRole("navigation", { name: "목차" });
    const toggle = toc.getByRole("button", { name: "목차" });
    await expect(toc.locator("ol")).toBeHidden();
    await toggle.focus();
    await page.keyboard.press("Enter");
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(toc.getByRole("list")).toBeVisible();
    await toc.getByRole("link").first().click();
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toc.locator("ol")).toBeHidden();
    await page.setViewportSize({ width: 1280, height: 720 });
    await expect(toc.getByRole("list")).toBeVisible();
    await expect(toggle).toHaveCount(0);
    await page.setViewportSize({ width: 375, height: 812 });
    await expect(toc.locator("ol")).toBeHidden();
  });
});

test.describe("블로그 FAQ와 목차 연결", () => {
  test("FAQ 묶음과 기존 제목은 목차에서 한 번씩만 연결된다", () => {
    const faq: BlogBlock = { type: "faq", question: "질문", answer: "답변" };
    const blocks: BlogBlock[] = [
      { type: "heading", level: 2, text: "본문" }, faq, faq,
      { type: "paragraph", text: "중간 설명" },
      { type: "heading", level: 2, text: "자주 묻는 질문 (FAQ)" }, faq,
      { type: "heading", level: 2, text: "마무리" },
    ];
    expect(getHeadingList({ blocks })).toEqual(["본문", "자주 묻는 질문", "자주 묻는 질문 (FAQ)", "마무리"]);
    expect(computeHeadingIds(blocks)).toEqual(["section-0", "section-1", undefined, undefined, "section-2", undefined, "section-3"]);
    expect(getHeadingList({ blocks: [] })).toEqual([]);
  });

  for (const width of [375, 1440]) {
    for (const slug of ["implant-screw-hole-resin-fell-out", "cold-sensitivity-after-cavity-treatment"]) {
      test(`${width}px FAQ 제목·답변·목차 연결: ${slug}`, async ({ page }) => {
        const post = BLOG_POSTS_SNAPSHOT.find((item) => item.slug === slug)!;
        const faqs = (post.blocks as BlogBlock[]).filter((block) => block.type === "faq");
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/blog/${post.category}/${slug}`);
        const group = page.getByRole("region", { name: "자주 묻는 질문", exact: true });
        await expect(group).toHaveCount(1);
        await expect(group.getByRole("heading", { level: 2 })).toHaveCount(1);
        await expect(group.getByRole("heading", { level: 3 })).toHaveCount(faqs.length);
        for (const faq of faqs) {
          await expect(group.getByText(faq.question, { exact: true })).toBeVisible();
          await expect(group.getByText(faq.answer, { exact: true })).toBeVisible();
        }
        const toc = page.getByRole("navigation", { name: "목차" });
        const toggle = toc.getByRole("button", { name: "목차" });
        if (width < 768) await toggle.click();
        const link = toc.getByRole("link", { name: "자주 묻는 질문", exact: true });
        await expect(link).toHaveCount(1);
        await expect(link).toHaveAttribute("href", `#${await group.getAttribute("id")}`);
        await link.click();
        await expect(page).toHaveURL(new RegExp(`#${await group.getAttribute("id")}$`));
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      });
    }
  }
});

test.describe("건강칼럼 반응형 읽기 배치", () => {
  for (const width of [360, 390, 1280, 1440]) {
    test(`${width}px 건강칼럼 탐색과 읽기 배치`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/blog");
      const card = page.locator("main article").first();
      await expect(card).toBeVisible();
      expect(await card.evaluate((node) => node.getBoundingClientRect().top + scrollY)).toBeLessThan(500);
      await page.goto("/blog/implant");
      const nav = page.getByRole("navigation", { name: "건강칼럼 주제" });
      const current = nav.getByRole("link", { name: "임플란트", exact: true });
      await expect(current).toHaveAttribute("aria-current", "page");
      await expect.poll(async () => current.evaluate((node) => {
        const r = node.getBoundingClientRect();
        const parent = node.parentElement!.getBoundingClientRect();
        return r.left >= parent.left && r.right <= parent.right + 1;
      })).toBe(true);
      expect((await current.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      await page.getByRole("navigation", { name: "이 주제에서 찾아보기" }).getByRole("link", { name: /^전체 글/ }).click();
      await expect(page).toHaveURL(/#hub-posts$/);
      await expect(page.getByRole("heading", { name: "전체 글 목록", exact: true })).toBeInViewport();
      await page.goto(ARTICLE);
      const toc = page.getByRole("navigation", { name: "목차" });
      const root = page.locator("[data-blog-reading-root]").filter({ visible: true });
      await expect(root).toHaveCount(1);
      await expect(root).toBeVisible();
      if (width < 768) {
        const toggle = toc.getByRole("button", { name: "목차", exact: true });
        expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await toggle.click();
        expect((await toc.getByRole("link").first().boundingBox())!.height).toBeGreaterThanOrEqual(44);
        await toc.getByRole("link").nth(1).click();
        await expect(toggle).toHaveAttribute("aria-expanded", "false");
        await expect(page.locator("#section-1")).toBeFocused();
      } else {
        const tocBox = (await toc.boundingBox())!;
        const rootBox = (await root.boundingBox())!;
        expect(tocBox.x + tocBox.width).toBeLessThanOrEqual(rootBox.x);
        expect(rootBox.y).toBeLessThan(700);
        await toc.getByRole("link").nth(1).click();
        await expect.poll(async () => (await toc.boundingBox())!.y).toBeGreaterThanOrEqual(90);
      }
      for (const name of ["칼럼 목록", "칼럼 목록으로"]) {
        expect((await page.getByRole("link", { name, exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      const shareButtons = page.getByRole("button", { name: "이 글 공유하기", exact: true });
      await expect(shareButtons).toHaveCount(width < 768 ? 1 : 2);
      const share = (await shareButtons.last().boundingBox())!;
      const feedback = (await page.getByText("궁금했던 점이 해결됐나요?", { exact: true }).boundingBox())!;
      const returnLink = (await page.getByRole("link", { name: "칼럼 목록으로", exact: true }).boundingBox())!;
      const author = (await page.getByRole("link", { name: "병원 소개 보기", exact: true }).boundingBox())!;
      expect(share.height).toBeGreaterThanOrEqual(44);
      expect(share.y).toBeGreaterThan(feedback.y + feedback.height);
      expect(share.y).toBe(returnLink.y);
      expect(share.y + share.height).toBeLessThan(author.y);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
  }
});
