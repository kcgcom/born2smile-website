import assert from "node:assert/strict";
import { test } from "node:test";
import {
  ADMIN_HOME_ITEM,
  ADMIN_NAV_GROUPS,
  ADMIN_SETTINGS_ITEM,
  INDEXING_ENDPOINT,
  MOBILE_PSI_ENDPOINT,
  getActiveAdminNavItem,
  getAdminNavHref,
  getAdminNavItemAriaCurrent,
  getAdminPreloadEndpoint,
  isAdminNavGroupActive,
  isAdminNavItemActive,
  isAdminTabActive,
} from "../lib/admin-navigation";

test("관리자 메뉴는 단독 홈·3대분류(분석·콘텐츠·점검)·단독 설정 및 고정 순서를 유지한다", () => {
  assert.equal(ADMIN_HOME_ITEM.label, "홈");
  assert.equal(ADMIN_HOME_ITEM.href, "/admin/operations/overview");
  assert.equal(ADMIN_SETTINGS_ITEM.label, "설정");
  assert.equal(ADMIN_SETTINGS_ITEM.href, "/admin/operations/settings");
  assert.deepEqual(
    ADMIN_SETTINGS_ITEM.tabs?.map((tab) => tab.label),
    ["병원 정보", "계정 관리"],
  );
  assert.deepEqual(
    ADMIN_NAV_GROUPS.map((group) => group.label),
    ["분석", "콘텐츠", "점검"],
  );
  assert.deepEqual(
    ADMIN_NAV_GROUPS.map((group) => group.items.map((item) => item.label)),
    [
      ["방문 통계", "검색·지도", "리서치"],
      ["작업함", "포스트", "발행 일정", "이미지"],
      ["색인 상태", "사이트 성능", "시스템 상태", "개발 참고"],
    ],
  );

  const healthGroup = ADMIN_NAV_GROUPS.find((group) => group.id === "health")!;
  const devItem = healthGroup.items.find((item) => item.label === "개발 참고")!;
  assert.equal(devItem.dividerBefore, true);
  assert.equal(devItem.badge, "내부");
});

test("모든 관리자 경로는 정확히 하나의 메뉴 항목과 예상 페이지 탭에만 매칭된다", () => {
  const cases: readonly {
    pathname: string;
    groupLabel: string | null;
    itemLabel: string;
    tabLabel: string | null;
    ariaCurrent: "page" | "location";
  }[] = [
    { pathname: "/admin/operations/overview", groupLabel: null, itemLabel: "홈", tabLabel: null, ariaCurrent: "page" },
    { pathname: "/admin/operations/traffic", groupLabel: "분석", itemLabel: "방문 통계", tabLabel: "방문·읽기", ariaCurrent: "page" },
    { pathname: "/admin/operations/conversion", groupLabel: "분석", itemLabel: "방문 통계", tabLabel: "문의·공유", ariaCurrent: "location" },
    { pathname: "/admin/operations/search", groupLabel: "분석", itemLabel: "검색·지도", tabLabel: "검색 성과", ariaCurrent: "page" },
    { pathname: "/admin/operations/business-profile", groupLabel: "분석", itemLabel: "검색·지도", tabLabel: "지도·병원 프로필", ariaCurrent: "location" },
    { pathname: "/admin/content/strategy", groupLabel: "분석", itemLabel: "리서치", tabLabel: "기회 분석", ariaCurrent: "page" },
    { pathname: "/admin/content/strategy/concept-review", groupLabel: "분석", itemLabel: "리서치", tabLabel: "기회 분석", ariaCurrent: "location" },
    { pathname: "/admin/content/trends", groupLabel: "분석", itemLabel: "리서치", tabLabel: "검색 트렌드·키워드", ariaCurrent: "location" },
    { pathname: "/admin/content/tasks", groupLabel: "콘텐츠", itemLabel: "작업함", tabLabel: "작업 목록", ariaCurrent: "page" },
    { pathname: "/admin/content/revisions/00000000-0000-4000-8000-000000000001", groupLabel: "콘텐츠", itemLabel: "작업함", tabLabel: "작업 목록", ariaCurrent: "location" },
    { pathname: "/admin/content/planner", groupLabel: "콘텐츠", itemLabel: "작업함", tabLabel: "작업 목록", ariaCurrent: "location" },
    { pathname: "/admin/content/review", groupLabel: "콘텐츠", itemLabel: "작업함", tabLabel: "작업 목록", ariaCurrent: "location" },
    { pathname: "/admin/content/strategy/actions", groupLabel: "콘텐츠", itemLabel: "작업함", tabLabel: "추천 작업", ariaCurrent: "location" },
    { pathname: "/admin/content/strategy/reevaluation-review", groupLabel: "콘텐츠", itemLabel: "작업함", tabLabel: "추천 작업", ariaCurrent: "location" },
    { pathname: "/admin/content/posts", groupLabel: "콘텐츠", itemLabel: "포스트", tabLabel: null, ariaCurrent: "page" },
    { pathname: "/admin/content/posts/new", groupLabel: "콘텐츠", itemLabel: "포스트", tabLabel: null, ariaCurrent: "location" },
    { pathname: "/admin/content/posts/implant-care", groupLabel: "콘텐츠", itemLabel: "포스트", tabLabel: null, ariaCurrent: "location" },
    { pathname: "/admin/content/schedule", groupLabel: "콘텐츠", itemLabel: "발행 일정", tabLabel: null, ariaCurrent: "page" },
    { pathname: "/admin/content/images", groupLabel: "콘텐츠", itemLabel: "이미지", tabLabel: null, ariaCurrent: "page" },
    { pathname: "/admin/system/indexing", groupLabel: "점검", itemLabel: "색인 상태", tabLabel: "색인 현황", ariaCurrent: "page" },
    { pathname: "/admin/system/indexnow", groupLabel: "점검", itemLabel: "색인 상태", tabLabel: "IndexNow", ariaCurrent: "location" },
    { pathname: "/admin/system/monitoring", groupLabel: "점검", itemLabel: "사이트 성능", tabLabel: null, ariaCurrent: "page" },
    { pathname: "/admin/system/overview", groupLabel: "점검", itemLabel: "시스템 상태", tabLabel: "요약", ariaCurrent: "page" },
    { pathname: "/admin/system/errors", groupLabel: "점검", itemLabel: "시스템 상태", tabLabel: "오류 기록", ariaCurrent: "location" },
    { pathname: "/admin/system/devtools/project", groupLabel: "점검", itemLabel: "개발 참고", tabLabel: "프로젝트 현황", ariaCurrent: "page" },
    { pathname: "/admin/system/devtools/ref", groupLabel: "점검", itemLabel: "개발 참고", tabLabel: "레퍼런스", ariaCurrent: "location" },
    { pathname: "/admin/operations/settings", groupLabel: null, itemLabel: "설정", tabLabel: "병원 정보", ariaCurrent: "page" },
    { pathname: "/admin/operations/accounts", groupLabel: null, itemLabel: "설정", tabLabel: "계정 관리", ariaCurrent: "location" },
  ];

  const allItems = [ADMIN_HOME_ITEM, ...ADMIN_NAV_GROUPS.flatMap((group) => group.items), ADMIN_SETTINGS_ITEM];

  for (const entry of cases) {
    const matchedItems = allItems.filter((item) => isAdminNavItemActive(entry.pathname, item));
    assert.deepEqual(
      matchedItems.map((item) => item.label),
      [entry.itemLabel],
      `${entry.pathname} must match exactly one nav item`,
    );

    const activeGroups = ADMIN_NAV_GROUPS.filter((group) => isAdminNavGroupActive(entry.pathname, group));
    assert.deepEqual(
      activeGroups.map((group) => group.label),
      entry.groupLabel ? [entry.groupLabel] : [],
      `${entry.pathname} group mismatch`,
    );

    const activeItem = getActiveAdminNavItem(entry.pathname);
    assert.equal(activeItem?.label, entry.itemLabel, entry.pathname);
    assert.equal(getAdminNavItemAriaCurrent(entry.pathname, activeItem!), entry.ariaCurrent, entry.pathname);

    if (entry.tabLabel) {
      assert.equal(activeItem?.tabs?.length, 2, `${entry.itemLabel} should have 2 page tabs`);
      const matchedTabs = activeItem!.tabs!.filter((tab) => isAdminTabActive(entry.pathname, tab));
      assert.deepEqual(
        matchedTabs.map((tab) => tab.label),
        [entry.tabLabel],
        `${entry.pathname} tab mismatch`,
      );
    } else {
      assert.equal(activeItem?.tabs, undefined, `${entry.itemLabel} should not have page tabs`);
    }
  }
});

test("작업 목록 쿼리 유지와 PSI·색인 사전 조회 매핑을 보존한다", () => {
  assert.equal(
    getAdminNavHref("/admin/content/tasks", "stage=review&q=%EC%9E%84%ED%94%8C%EB%9E%80%ED%8A%B8"),
    "/admin/content/tasks?stage=review&q=%EC%9E%84%ED%94%8C%EB%9E%80%ED%8A%B8",
  );
  assert.equal(getAdminNavHref("/admin/content/tasks", ""), "/admin/content/tasks");
  assert.equal(
    getAdminNavHref("/admin/content/posts?status=published", "stage=review"),
    "/admin/content/posts?status=published",
  );

  assert.equal(getAdminPreloadEndpoint("/admin/system/monitoring"), MOBILE_PSI_ENDPOINT);
  assert.equal(getAdminPreloadEndpoint("/admin/system/indexing"), INDEXING_ENDPOINT);
  assert.equal(getAdminPreloadEndpoint("/admin/system/indexnow"), null);
  assert.equal(getAdminPreloadEndpoint("/admin/operations/overview"), null);
});
