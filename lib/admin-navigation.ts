import { ADMIN_HOME } from "@/lib/admin-access";

export interface AdminPageTab {
  href: string;
  label: string;
  exact?: boolean;
  matchPaths?: readonly string[];
}

export interface AdminNavItem {
  href: string;
  label: string;
  exact?: boolean;
  matchPaths?: readonly string[];
  tabs?: readonly AdminPageTab[];
}

export interface AdminNavGroup {
  id: "analytics" | "content" | "health";
  label: string;
  items: readonly AdminNavItem[];
}

export const PERFORMANCE_PATH = "/admin/system/monitoring";
export const MOBILE_PSI_ENDPOINT = "/api/dev/pagespeed?strategy=mobile";
export const INDEXING_PATH = "/admin/system/indexing";
export const SITEMAP_PATH = "/admin/system/sitemap";
export const INDEXING_ENDPOINT = "/api/admin/indexing-status";
export const SITEMAP_ENDPOINT = "/api/admin/sitemap-status";

export const ADMIN_HOME_ITEM: AdminNavItem = {
  href: ADMIN_HOME.operations,
  label: "홈",
};

export const ADMIN_SETTINGS_ITEM: AdminNavItem = {
  href: "/admin/operations/settings",
  label: "설정",
  tabs: [
    { href: "/admin/operations/settings", label: "병원 정보" },
    { href: "/admin/operations/accounts", label: "계정 관리" },
  ],
};

export const ADMIN_NAV_GROUPS: readonly AdminNavGroup[] = [
  {
    id: "analytics",
    label: "분석",
    items: [
      {
        href: "/admin/operations/search",
        label: "검색·지도",
        tabs: [
          { href: "/admin/operations/search", label: "검색 성과" },
          { href: "/admin/operations/business-profile", label: "지도·병원 프로필" },
        ],
      },
      {
        href: "/admin/operations/traffic",
        label: "방문·문의",
        tabs: [
          { href: "/admin/operations/traffic", label: "사이트 방문" },
          { href: "/admin/operations/conversion", label: "문의 전환" },
        ],
      },
      {
        href: "/admin/operations/blog",
        label: "블로그 성과",
        tabs: [
          { href: "/admin/operations/blog", label: "읽기·방문", exact: true },
          { href: "/admin/operations/blog/sharing", label: "공유·기여" },
          { href: "/admin/operations/blog/search", label: "블로그 검색" },
        ],
      },
    ],
  },
  {
    id: "content",
    label: "콘텐츠",
    items: [
      {
        href: "/admin/content/strategy",
        label: "리서치",
        tabs: [
          {
            href: "/admin/content/strategy",
            label: "기회 분석",
            exact: true,
            matchPaths: ["/admin/content/strategy/concept-review"],
          },
          { href: "/admin/content/trends", label: "검색 트렌드·키워드" },
        ],
      },
      {
        href: ADMIN_HOME.content,
        label: "작업함",
        tabs: [
          {
            href: ADMIN_HOME.content,
            label: "작업 목록",
            matchPaths: [
              "/admin/content/revisions",
            ],
          },
          {
            href: "/admin/content/strategy/actions",
            label: "추천 작업",
            matchPaths: ["/admin/content/strategy/reevaluation-review"],
          },
        ],
      },
      {
        href: "/admin/content/posts?status=published",
        label: "포스트",
      },
      {
        href: "/admin/content/schedule",
        label: "발행 일정",
      },
      {
        href: "/admin/content/images",
        label: "이미지",
      },
    ],
  },
  {
    id: "health",
    label: "점검",
    items: [
      {
        href: SITEMAP_PATH,
        label: "사이트맵·색인",
        tabs: [
          { href: SITEMAP_PATH, label: "사이트맵 점검" },
          { href: INDEXING_PATH, label: "색인 현황" },
        ],
      },
      {
        href: PERFORMANCE_PATH,
        label: "사이트 성능",
      },
      {
        href: ADMIN_HOME.system,
        label: "시스템 상태",
      },
    ],
  },
];

export function getAdminBasePath(href: string): string {
  const [targetPath] = href.split("?", 1);
  return targetPath;
}

export function matchesAdminPath(
  pathname: string,
  targetHref: string,
  exact = false,
): boolean {
  const targetPath = getAdminBasePath(targetHref);
  if (exact) {
    return pathname === targetPath;
  }
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}

export function isAdminTabActive(pathname: string, tab: AdminPageTab): boolean {
  if (matchesAdminPath(pathname, tab.href, tab.exact)) {
    return true;
  }
  return Boolean(tab.matchPaths?.some((path) => matchesAdminPath(pathname, path)));
}

export function isAdminNavItemActive(pathname: string, item: AdminNavItem): boolean {
  if (item.tabs?.length) {
    return item.tabs.some((tab) => isAdminTabActive(pathname, tab));
  }
  if (matchesAdminPath(pathname, item.href, item.exact)) {
    return true;
  }
  return Boolean(item.matchPaths?.some((path) => matchesAdminPath(pathname, path)));
}

export function isAdminNavGroupActive(pathname: string, group: AdminNavGroup): boolean {
  return group.items.some((item) => isAdminNavItemActive(pathname, item));
}

export function getActiveAdminNavItem(pathname: string): AdminNavItem | null {
  if (isAdminNavItemActive(pathname, ADMIN_HOME_ITEM)) {
    return ADMIN_HOME_ITEM;
  }
  for (const group of ADMIN_NAV_GROUPS) {
    const match = group.items.find((item) => isAdminNavItemActive(pathname, item));
    if (match) return match;
  }
  if (isAdminNavItemActive(pathname, ADMIN_SETTINGS_ITEM)) {
    return ADMIN_SETTINGS_ITEM;
  }
  return null;
}

export function getAdminNavItemAriaCurrent(
  pathname: string,
  item: AdminNavItem,
): "page" | "location" | undefined {
  if (!isAdminNavItemActive(pathname, item)) return undefined;
  return pathname === getAdminBasePath(item.href) ? "page" : "location";
}

export function getAdminNavHref(href: string, tasksListQuery: string): string {
  if (href === ADMIN_HOME.content && tasksListQuery) {
    return `${href}?${tasksListQuery}`;
  }
  return href;
}

export function getAdminPreloadEndpoint(href: string): string | null {
  const basePath = getAdminBasePath(href);
  if (basePath === PERFORMANCE_PATH) return MOBILE_PSI_ENDPOINT;
  if (basePath === SITEMAP_PATH) return SITEMAP_ENDPOINT;
  if (basePath === INDEXING_PATH) return INDEXING_ENDPOINT;
  return null;
}
