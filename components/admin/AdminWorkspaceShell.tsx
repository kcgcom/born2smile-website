"use client";

import Link from "next/link";
import { Suspense, useMemo, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import {
  BarChart3,
  Code2,
  FileText,
  Gauge,
  KanbanSquare,
  LayoutDashboard,
  Server,
  Settings,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { DashboardHeader } from "@/components/admin/DashboardHeader";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";
import { AdminBrowserPresence } from "@/components/admin/AdminBrowserPresence";
import { ADMIN_HOME } from "@/lib/admin-access";
import { SENTRY_ISSUE_HISTORY_PATH } from "@/lib/admin-sentry-issues";
import { preloadAdminApi } from "@/app/admin/(dashboard)/components/useAdminApi";

interface AdminWorkspaceShellProps {
  children: React.ReactNode;
}

interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  aliases?: string[];
}

interface WorkspaceConfig {
  id: string;
  href: string;
  label: string;
  icon: LucideIcon;
  tabs: NavItem[];
}

const PERFORMANCE_PATH = "/admin/system/monitoring";
const MOBILE_PSI_ENDPOINT = "/api/dev/pagespeed?strategy=mobile";
const INDEXING_PATH = "/admin/system/indexing";
const INDEXING_ENDPOINT = "/api/admin/indexing-status";
const STATISTICS_TABS = [
  { href: "/admin/operations/search", label: "검색 성과" },
  { href: "/admin/operations/traffic", label: "방문·읽기" },
  { href: "/admin/operations/conversion", label: "문의·공유" },
  { href: "/admin/operations/business-profile", label: "지도·병원 프로필" },
] as const;
const SETTINGS_TABS = [
  { href: "/admin/operations/settings", label: "병원 정보·진료시간" },
  { href: "/admin/operations/accounts", label: "계정·접속 관리" },
] as const;
const MONITORING_TABS = [
  { href: ADMIN_HOME.system, label: "요약" },
  { href: PERFORMANCE_PATH, label: "성능" },
  { href: SENTRY_ISSUE_HISTORY_PATH, label: "오류 기록" },
  { href: INDEXING_PATH, label: "색인 상태" },
  { href: "/admin/system/indexnow", label: "IndexNow" },
] as const;
const DEVELOPMENT_TABS = [
  { href: "/admin/system/devtools/project", label: "프로젝트 현황" },
  { href: "/admin/system/devtools/ref", label: "레퍼런스" },
] as const;
const CONTENT_WORK_TABS = [
  { href: ADMIN_HOME.content, label: "작업 목록", related: ["/admin/content/revisions"] },
  { href: "/admin/content/strategy/actions", label: "추천 작업", related: ["/admin/content/strategy/reevaluation-review"] },
  { href: "/admin/content/strategy", label: "기회 분석" },
  { href: "/admin/content/trends", label: "검색 트렌드·키워드" },
];
const POST_MANAGEMENT_TABS = [
  { href: "/admin/content/posts?status=published", label: "포스트" },
  { href: "/admin/content/schedule", label: "발행 일정" },
  { href: "/admin/content/images", label: "이미지" },
] as const;

function preloadTabData(href: string) {
  if (href === PERFORMANCE_PATH) preloadAdminApi(MOBILE_PSI_ENDPOINT);
  if (href === INDEXING_PATH) preloadAdminApi(INDEXING_ENDPOINT);
}

const WORKSPACES: WorkspaceConfig[] = [
  {
    id: "operations",
    href: ADMIN_HOME.operations,
    label: "운영",
    icon: LayoutDashboard,
    tabs: [
      { href: "/admin/operations/overview", label: "TODAY", icon: LayoutDashboard },
      { href: STATISTICS_TABS[0].href, label: "통계", icon: BarChart3, aliases: STATISTICS_TABS.slice(1).map(tab => tab.href) },
      { href: SETTINGS_TABS[0].href, label: "설정", icon: Settings, aliases: SETTINGS_TABS.slice(1).map(tab => tab.href) },
    ],
  },
  {
    id: "content",
    href: ADMIN_HOME.content,
    label: "콘텐츠",
    icon: FileText,
    tabs: [
      { href: ADMIN_HOME.content, label: "작업함", icon: KanbanSquare, aliases: ["/admin/content/planner", "/admin/content/strategy", "/admin/content/trends", "/admin/content/revisions"] },
      { href: POST_MANAGEMENT_TABS[0].href, label: "게시물 관리", icon: FileText, aliases: POST_MANAGEMENT_TABS.slice(1).map(tab => tab.href) },
    ],
  },
  {
    id: "system",
    href: ADMIN_HOME.system,
    label: "시스템",
    icon: Server,
    tabs: [
      { href: MONITORING_TABS[0].href, label: "모니터링", icon: Gauge, aliases: MONITORING_TABS.slice(1).map(tab => tab.href) },
      { href: DEVELOPMENT_TABS[0].href, label: "개발", icon: Code2, aliases: DEVELOPMENT_TABS.slice(1).map(tab => tab.href) },
    ],
  },
];

function isActivePath(pathname: string, href: string) {
  const [targetPath] = href.split("?", 1);
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}

function isWorkspaceActive(pathname: string, workspace: WorkspaceConfig) {
  if (isActivePath(pathname, workspace.href)) {
    return true;
  }

  return workspace.tabs.some((tab) => isItemActive(pathname, tab));
}

function isItemActive(pathname: string, item: NavItem) {
  return isActivePath(pathname, item.href) || Boolean(item.aliases?.some(path => isActivePath(pathname, path)));
}

function getWorkspace(pathname: string) {
  return WORKSPACES.find((workspace) => isWorkspaceActive(pathname, workspace));
}

function WorkspaceNav({ pathname }: { pathname: string }) {
  return (
    <nav
      className={`flex [&>a]:flex-1 lg:[&>a]:flex-none gap-1 rounded-2xl bg-slate-100/80 p-1 lg:flex lg:shrink-0`}
      aria-label="관리자 워크스페이스"
    >
      {WORKSPACES.map((workspace) => {
        const Icon = workspace.icon;
        const active = isWorkspaceActive(pathname, workspace);
        return (
          <Link
            key={workspace.id}
            href={workspace.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 items-center justify-center gap-1 whitespace-nowrap rounded-xl px-1.5 py-2.5 text-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:gap-2 sm:px-3 lg:px-3 ${
              active
                ? "bg-white font-semibold text-[var(--color-primary)] shadow-sm"
                : "font-medium text-[var(--muted)] hover:text-[var(--foreground)]"
            }`}
          >
            <Icon size={16} className="shrink-0" aria-hidden="true" />
            <span>{workspace.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

function SectionTabs({
  pathname,
  workspace,
}: {
  pathname: string;
  workspace: WorkspaceConfig;
}) {
  if (!workspace.tabs?.length) {
    return null;
  }


  return (
    <nav
      className="rounded-xl bg-slate-100/80 p-1 lg:min-w-0 lg:flex-1"
      aria-label={`${workspace.label} 세부 화면`}
    >
      <div className={`grid gap-1 lg:flex lg:flex-wrap ${workspace.tabs.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {workspace.tabs.map((tab) => {
          const Icon = tab.icon;
          const active = isItemActive(pathname, tab);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              onPointerEnter={() => preloadTabData(tab.href)}
              onFocus={() => preloadTabData(tab.href)}
              aria-current={active ? "page" : undefined}
              className={`flex min-h-11 min-w-0 items-center justify-center gap-1 whitespace-normal rounded-lg border-b-2 border-transparent px-0.5 py-2 text-center text-sm leading-5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 sm:px-3 lg:whitespace-nowrap ${
                active
                  ? "border-amber-800 bg-white font-semibold text-amber-900 shadow-sm"
                  : "font-medium text-[var(--muted)] hover:text-[var(--foreground)]"
              }`}
            >
              <Icon size={13} className="hidden shrink-0 sm:block" aria-hidden="true" />
              <span className="break-keep">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

const SUBSECTION_COLUMNS: Record<number, string> = {
  3: "grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
  5: "grid-cols-3 sm:grid-cols-5",
};

function SubsectionNav({ pathname, label, tabs }: {
  pathname: string;
  label: string;
  tabs: readonly { href: string; label: string }[];
}) {
  const active = tabs.find(tab => isActivePath(pathname, tab.href));
  if (!active) return null;

  const columns = SUBSECTION_COLUMNS[tabs.length] ?? "grid-cols-2";
  return (
    <nav aria-label={label} className={`mt-2 grid gap-1 rounded-xl bg-slate-100/80 p-1 ${columns}`}>
      {tabs.map(tab => (
        <Link
          key={tab.href}
          href={tab.href}
          onPointerEnter={() => preloadTabData(tab.href)}
          onFocus={() => preloadTabData(tab.href)}
          aria-current={tab === active ? "page" : undefined}
          className={`flex min-h-11 min-w-0 items-center justify-center rounded-lg border-b-2 px-2 py-2 text-center text-sm break-keep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            tab === active
              ? "border-blue-700 bg-white font-semibold text-blue-800 shadow-sm"
              : "border-transparent font-medium text-slate-700 hover:bg-white"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

function ContentWorkNav({ pathname }: { pathname: string }) {
  const searchParams = useSearchParams();
  const [lastListQuery, setLastListQuery] = useState("");
  const listQuery = pathname === ADMIN_HOME.content ? searchParams.toString() : lastListQuery;
  if (listQuery !== lastListQuery) setLastListQuery(listQuery);

  const active = CONTENT_WORK_TABS.find(tab =>
    isActivePath(pathname, tab.href) || tab.related?.some(href => isActivePath(pathname, href))
  );
  if (!active) return null;

  return (
    <nav aria-label="콘텐츠 작업함 화면" className="mt-2 grid grid-cols-2 gap-1 rounded-xl bg-slate-100/80 p-1 sm:grid-cols-4">
      {CONTENT_WORK_TABS.map(tab => (
        <Link
          key={tab.href}
          href={tab.href === ADMIN_HOME.content && listQuery ? `${tab.href}?${listQuery}` : tab.href}
          aria-current={tab === active ? "page" : undefined}
          className={`flex min-h-11 min-w-0 items-center justify-center rounded-lg border-b-2 px-2 py-2 text-center text-sm break-keep focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 ${
            tab === active
              ? "border-blue-700 bg-white font-semibold text-blue-800 shadow-sm"
              : "border-transparent font-medium text-slate-700 hover:bg-white"
          }`}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}

export function AdminWorkspaceShell({ children }: AdminWorkspaceShellProps) {
  const pathname = usePathname();
  const { access } = useAdminAuthState();

  const workspace = useMemo(() => getWorkspace(pathname), [pathname]);

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f5f8ff_0%,#f8fafc_16%,#f8fafc_100%)] max-sm:[&_button]:min-h-11 max-sm:[&_summary]:min-h-11 max-sm:[&_select]:min-h-11 max-sm:[&_input:not([type=checkbox]):not([type=radio])]:min-h-11">
      <DashboardHeader />
      <AdminBrowserPresence />

      <div className="mx-auto max-w-7xl px-3 py-2 sm:px-6 sm:py-6 lg:py-3">
        <AdminSurface tone="white" className="rounded-2xl px-2 py-2 sm:px-4 sm:py-3 lg:px-2 lg:py-2">
          <div className="flex flex-col gap-1.5 sm:gap-3 lg:flex-row lg:items-center lg:gap-2">
            {access?.isOwner && <WorkspaceNav pathname={pathname} />}
            {workspace && <SectionTabs pathname={pathname} workspace={workspace} />}
          </div>
          {access?.isOwner && <SubsectionNav pathname={pathname} label="통계 세부 화면" tabs={STATISTICS_TABS} />}
          {access?.isOwner && <SubsectionNav pathname={pathname} label="설정 세부 화면" tabs={SETTINGS_TABS} />}
          {access?.isOwner && <SubsectionNav pathname={pathname} label="모니터링 세부 화면" tabs={MONITORING_TABS} />}
          {access?.isOwner && <SubsectionNav pathname={pathname} label="개발 세부 화면" tabs={DEVELOPMENT_TABS} />}
          {access?.isOwner && <SubsectionNav pathname={pathname} label="게시물 관리 세부 화면" tabs={POST_MANAGEMENT_TABS} />}
          {access?.isOwner && <Suspense><ContentWorkNav pathname={pathname} /></Suspense>}
        </AdminSurface>

        <div className="mt-3 sm:mt-6">{children}</div>
      </div>
    </div>
  );
}
