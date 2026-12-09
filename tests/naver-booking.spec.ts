import { expect, test } from "@playwright/test";

const BOOKING_URL = "https://m.booking.naver.com/booking/16/bizes/1768707?theme=place&lang=ko&area=ple";

for (const viewport of [
  { width: 1440, height: 900 },
  { width: 320, height: 800 },
]) {
  test(`${viewport.width}px / 본문의 진료 예약·문의 링크가 문의·예약 페이지를 거쳐 예약 페이지로 연결된다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route("https://m.booking.naver.com/**", (route) =>
      route.fulfill({ body: "네이버 예약 테스트" }),
    );
    await page.goto("/");
    const main = page.getByRole("main");
    const cta = main.getByRole("link", { name: "진료 예약·문의", exact: true });
    await expect(cta).toBeVisible();
    await expect(cta).toHaveAttribute("href", "/contact");

    await cta.click();
    await expect(page).toHaveURL("/contact");
    await expect(main.getByRole("link", { name: /^대표전화/ })).toHaveAttribute("href", "tel:18337552");
    await main.getByRole("link", { name: "네이버 예약", exact: true }).click();
    await expect(page).toHaveURL(BOOKING_URL);
  });

  test(`${viewport.width}px /contact 본문의 네이버 예약 버튼이 예약 페이지로 이동한다`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.route("https://m.booking.naver.com/**", (route) =>
      route.fulfill({ body: "네이버 예약 테스트" }),
    );
    await page.goto("/contact");
    const main = page.getByRole("main");
    const hint = main.getByTestId("contact-booking-phone-hint");
    const booking = main.getByRole("link", { name: "네이버 예약", exact: true });
    await expect(hint).toBeVisible();
    await expect(booking).toBeVisible();
    const phone = main.getByRole("link", { name: /^대표전화/ });
    const [hintBox, bookingBox, phoneBox] = await Promise.all([
      hint.boundingBox(),
      booking.boundingBox(),
      phone.boundingBox(),
    ]);
    expect(hintBox!.y + hintBox!.height).toBeLessThanOrEqual(bookingBox!.y);
    expect(bookingBox!.y + bookingBox!.height).toBeLessThanOrEqual(phoneBox!.y);
    await booking.click();
    await expect(page).toHaveURL(BOOKING_URL);
  });
}

test("320px 모바일 하단의 문의·예약에서 전화와 네이버 예약에 접근한다", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 });
  await page.route("https://m.booking.naver.com/**", (route) =>
    route.fulfill({ body: "네이버 예약 테스트" }),
  );
  await page.goto("/");

  const menu = page.getByRole("navigation", { name: "빠른 메뉴" });
  const links = menu.getByRole("link");
  const contact = menu.getByRole("link", { name: "문의·예약" });
  await expect(contact).toBeVisible();
  const contactBox = (await contact.boundingBox())!;
  for (const link of await links.all()) {
    await expect(link).toBeInViewport({ ratio: 1 });
    const box = await link.boundingBox();
    expect(box!.y).toBe(contactBox.y);
    expect(box!.width).toBeGreaterThanOrEqual(44);
    expect(box!.height).toBeGreaterThanOrEqual(44);
  }

  const contactLabelLineCount = await contact.evaluate(async (link) => {
    await document.fonts.ready;
    const text = document.createTreeWalker(link, NodeFilter.SHOW_TEXT);
    const range = document.createRange();
    const lines = new Set<number>();
    while (text.nextNode()) {
      if (!text.currentNode.textContent?.trim()) continue;
      range.selectNodeContents(text.currentNode);
      for (const rect of range.getClientRects()) {
        if (rect.width && rect.height) lines.add(rect.top);
      }
    }
    return lines.size;
  });
  expect(contactLabelLineCount).toBe(1);
  await contact.click();
  await expect(page).toHaveURL("/contact");
  await expect(contact).toHaveAttribute("aria-current", "page");
  const main = page.getByRole("main");
  await expect(main.getByRole("link", { name: /^대표전화/ })).toHaveAttribute("href", "tel:18337552");
  await main.getByRole("link", { name: "네이버 예약" }).click();
  await expect(page).toHaveURL(BOOKING_URL);
});
