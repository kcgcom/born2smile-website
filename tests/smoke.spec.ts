import { test, expect } from './helpers/hydrated-test';
import { openMobileMenu } from './helpers/mobile-menu';

test.describe('Smoke Tests', () => {
  test('홈페이지 로드', async ({ page }) => {
    const response = await page.goto('/');
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toContainText('서울본치과');
  });

  test('모바일 하단의 현재 페이지 링크를 누르면 열린 상단 메뉴가 닫힌다', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/treatments');

    await openMobileMenu(page);
    await expect(page.locator('#mobile-menu')).toBeVisible();

    const currentLink = page
      .getByRole('navigation', { name: '빠른 메뉴' })
      .getByRole('link', { name: '진료안내', exact: true });
    await expect(currentLink).toHaveAttribute('aria-current', 'page');
    await currentLink.click();

    await expect(page).toHaveURL('/treatments');
    await expect(page.locator('#mobile-menu')).toHaveCount(0);
    await expect(page.getByRole('button', { name: '메뉴 열기' })).toHaveAttribute('aria-expanded', 'false');
  });

  test('진료 목록 페이지', async ({ page }) => {
    const response = await page.goto('/treatments');
    expect(response?.status()).toBe(200);
    const main = page.getByRole('main');
    await expect(main.getByRole('heading', { level: 1, name: '진료 안내' })).toBeVisible();
    await main.getByRole('link', { name: /^임플란트/ }).click();
    await expect(page).toHaveURL('/treatments/implant');
  });

  test('진료 상세 페이지 — 임플란트', async ({ page }) => {
    const response = await page.goto('/treatments/implant');
    expect(response?.status()).toBe(200);
    await expect(page.locator('body')).toContainText('임플란트');
    await expect(page.locator('text=자주 묻는 질문')).toBeVisible();
  });

  test('블로그 목록 페이지', async ({ page }) => {
    const response = await page.goto('/blog');
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
  });

  test('구형 블로그 URL 리다이렉트', async ({ page }) => {
    const response = await page.goto('/blog/electric-vs-manual-toothbrush');
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL(/\/blog\/prevention\/electric-vs-manual-toothbrush$/);
  });

  test('다른 카테고리로 접속한 글은 정규 URL로 이동한다', async ({ page }) => {
    const response = await page.goto('/blog/implant/electric-vs-manual-toothbrush');
    expect(response?.status()).toBe(200);
    await expect(page).toHaveURL('/blog/prevention/electric-vs-manual-toothbrush');
  });

  test('FAQ 페이지', async ({ page }) => {
    const response = await page.goto('/faq');
    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.locator('body')).toContainText('자주 묻는 질문');
  });

  test('404 페이지', async ({ page }) => {
    const hydrationErrors: string[] = [];
    page.on('pageerror', error => {
      if (/hydration|minified react error #418/i.test(error.message)) hydrationErrors.push(error.message);
    });
    const response = await page.goto('/this-page-does-not-exist');
    expect(response?.status()).toBe(404);
    const main = page.getByRole('main');
    await expect(main).toHaveCount(1);
    await expect(main.getByRole('heading', { name: '404' })).toBeVisible();
    await main.getByRole('link', { name: '홈으로 돌아가기' }).click();
    await expect(page).toHaveURL('/');
    expect(hydrationErrors).toEqual([]);
  });

  test('관리자 기본 진입은 admin 로그인으로 수렴', async ({ page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin\/login$/);
  });

  test("원장 로그인 화면과 직원 이전 안내 화면을 구분한다", async ({ page }) => {
    await page.goto("/admin/login");
    await expect(page.getByText("관리자 전용", { exact: true })).toBeVisible();
    await expect(page.getByText("등록된 관리자 계정만 접근 가능합니다", { exact: true })).toBeVisible();
    await expect(page.getByRole("checkbox", { name: /이 기기에서 로그인 유지/ })).not.toBeChecked();
    await expect(page.getByRole("button", { name: "Google 로그인", exact: true })).toBeVisible();
    await expect(page.getByLabel("이메일", { exact: true })).toHaveCount(0);

    await page.goto("/staff/posts");
    await expect(page.getByText("직원 페이지가 이전되었습니다", { exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "desk.born2smile.co.kr 열기", exact: true })).toHaveAttribute("href", "https://desk.born2smile.co.kr");
  });

  test('콘텐츠 워크스페이스 핵심 경로는 로그인으로 보호된다', async ({ page }) => {
    for (const path of [
      '/admin/content/posts',
      '/admin/content/trends',
      '/admin/content/schedule',
      '/admin/content/posts/new',
    ]) {
      await page.goto(path);
      const redirected = new URL(page.url());
      expect(redirected.pathname).toBe('/admin/login');
      expect(redirected.searchParams.get('next')).toBe(path);
    }
  });

  test("사용하지 않는 관리자 주소는 404를 반환한다", async ({ request }) => {
    const retiredPaths = [
      "/admin/operations",
      "/admin/system/devtools",
      "/admin/system/devtools/project",
      "/admin/system/devtools/ref",
      "/admin/system/closures",
      "/admin/analysis/search",
      "/admin/analysis/traffic",
      "/admin/analysis/business-profile",
      "/admin/system/settings",
      "/admin/analysis/indexing",
      "/admin/operations/indexnow",
      "/admin/system/errors",
      "/admin/content/planner",
      "/admin/content/review",
      "/admin/content/strategy",
      "/admin/content/strategy/rules",
      "/admin/content/strategy/evidence",
      "/admin/content/stats",
    ];
    for (const path of retiredPaths) {
      const response = await request.get(path, {
        maxRedirects: 0,
        headers: { Cookie: "born2smile-admin-session=test-marker" },
      });
      expect(response.status(), path).toBe(404);
    }
  });

  test("직원 주소는 사내 데스크 이전 안내 화면으로 연결된다", async ({ request }) => {
    for (const path of ["/staff", "/staff/closures", "/staff/first-visit/review", "/staff/insurance-forms", "/staff/posts"]) {
      const response = await request.get(path, { maxRedirects: 0 });
      expect(response.status(), path).toBe(200);
      expect(await response.text(), path).toContain("직원 페이지가 이전되었습니다");
    }
  });

  test('인증 쿠키가 없거나 이름만 일치하는 쿠키로는 미리보기 권한을 얻을 수 없다', async ({ request }) => {
    const preview = '/admin/preview/implant/test-unpublished-preview';
    for (const headers of [undefined, { Cookie: 'born2smile-admin-session=present' }]) {
      const response = await request.get(preview, { maxRedirects: 0, headers });
      expect(response.status()).toBe(307);
      expect(new URL(response.headers().location, response.url()).pathname).toBe('/admin/login');
    }
  });

  test('위조된 세션 쿠키로 관리자 대시보드에 접근하면 서버가 307로 로그인 화면에 리다이렉트한다', async ({ request }) => {
    const response = await request.get('/admin/operations/settings?tab=security', {
      maxRedirects: 0,
      headers: { Cookie: 'born2smile-admin-session=forged-invalid-token' },
    });
    expect(response.status()).toBe(307);
    const redirected = new URL(response.headers().location, response.url());
    expect(redirected.pathname).toBe('/admin/login');
    expect(redirected.searchParams.get('next')).toBe('/admin/operations/settings?tab=security');
  });
});