"use client";

import Link, { useLinkStatus } from "next/link";
import { Suspense, useEffect, useId, useMemo, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { Settings } from "lucide-react";
import { DashboardHeader } from "@/components/admin/DashboardHeader";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";
import { AdminBrowserPresence } from "@/components/admin/AdminBrowserPresence";
import { ADMIN_HOME } from "@/lib/admin-access";
import {
  ADMIN_HOME_ITEM,
  ADMIN_NAV_GROUPS,
  ADMIN_SETTINGS_ITEM,
  getActiveAdminNavItem,
  getAdminNavHref,
  getAdminNavItemAriaCurrent,
  getAdminPreloadEndpoint,
  isAdminNavGroupActive,
  isAdminNavItemActive,
  isAdminTabActive,
  type AdminNavGroup,
  type AdminNavItem,
} from "@/lib/admin-navigation";
import { preloadAdminApi } from "@/app/admin/(dashboard)/components/useAdminApi";

interface AdminWorkspaceShellProps {
  children: React.ReactNode;
}

function preloadTabData(href: string) {
  const endpoint = getAdminPreloadEndpoint(href);
  if (endpoint) preloadAdminApi(endpoint);
}

function NavigationStatus() {
  const { pending } = useLinkStatus();
  if (!pending) return null;

  return (
    <span
      role="status"
      className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-[var(--color-primary)] motion-safe:animate-pulse"
    >
      <span className="sr-only">페이지를 불러오는 중</span>
    </span>
  );
}

function TasksQuerySync({
  pathname,
  onSync,
}: {
  pathname: string;
  onSync: (query: string) => void;
}) {
  const searchParams = useSearchParams();
  const query = searchParams.toString();

  useEffect(() => {
    if (pathname === ADMIN_HOME.content) {
      onSync(query);
    }
  }, [onSync, pathname, query]);

  return null;
}

function MenuLinks({
  group,
  pathname,
  onNavigate,
}: {
  group: AdminNavGroup;
  pathname: string;
  onNavigate?: () => void;
}) {
  return (
    <ul aria-label={group.label} className="space-y-1 lg:space-y-0.5">
      {group.items.map((item) => {
        const active = isAdminNavItemActive(pathname, item);
        return (
          <li
            key={item.href}
            className={item.dividerBefore ? "mt-2 border-t border-slate-200/80 pt-2" : undefined}
          >
            <Link
              href={item.href}
              onClick={() => {
                if (!onNavigate) return;
                const target = new URL(item.href, window.location.href);
                if (target.pathname === window.location.pathname && target.search === window.location.search) {
                  onNavigate();
                }
              }}
              onNavigate={onNavigate}
              onPointerEnter={() => preloadTabData(item.href)}
              onFocus={() => preloadTabData(item.href)}
              aria-current={getAdminNavItemAriaCurrent(pathname, item)}
              className={`relative flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] lg:min-h-9 ${
                active
                  ? "bg-blue-50 font-semibold text-[var(--color-primary-dark)] lg:bg-white lg:shadow-2xs lg:ring-1 lg:ring-blue-600/15 lg:before:absolute lg:before:inset-y-1.5 lg:before:left-0 lg:before:w-0.5 lg:before:rounded-full lg:before:bg-[var(--color-primary)]"
                  : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900 lg:hover:bg-white/70"
              }`}
            >
              <span>{item.label}</span>
              {item.badge && (
                <>
                  {" "}
                  <span
                    className={`ml-auto shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-medium ${
                      active
                        ? "bg-white/85 text-[var(--color-primary-dark)] lg:bg-blue-50"
                        : "bg-slate-100 text-slate-600 lg:bg-slate-200/70"
                    }`}
                  >
                    {item.badge}
                  </span>
                </>
              )}
              <NavigationStatus />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function MobileAdminMenu({ pathname }: { pathname: string }) {
  const menuId = useId();
  const menu = useRef<HTMLDivElement>(null);
  const triggers = useRef<Record<string, HTMLButtonElement | null>>({});
  const [openGroupId, setOpenGroupId] = useState<string | null>(null);
  const openGroup = ADMIN_NAV_GROUPS.find((group) => group.id === openGroupId) ?? null;
  const isHomeActive = isAdminNavItemActive(pathname, ADMIN_HOME_ITEM);
  const isSettingsActive = isAdminNavItemActive(pathname, ADMIN_SETTINGS_ITEM);

  useEffect(() => {
    if (!openGroupId) return;
    function closeOnOutsidePointer(event: PointerEvent) {
      if (event.target instanceof Node && !menu.current?.contains(event.target)) {
        setOpenGroupId(null);
      }
    }
    document.addEventListener("pointerdown", closeOnOutsidePointer);
    return () => document.removeEventListener("pointerdown", closeOnOutsidePointer);
  }, [openGroupId]);

  return (
    <div
      ref={menu}
      role="group"
      aria-label="관리자 메뉴 구분"
      className="relative grid grid-cols-[auto_1fr_1fr_1fr_auto] gap-1 bg-white px-2 py-1 lg:hidden"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpenGroupId(null);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !openGroupId) return;
        event.stopPropagation();
        const activeTrigger = triggers.current[openGroupId];
        setOpenGroupId(null);
        activeTrigger?.focus();
      }}
    >
      <Link
        href={ADMIN_HOME_ITEM.href}
        onClick={() => {
          const target = new URL(ADMIN_HOME_ITEM.href, window.location.href);
          if (target.pathname === window.location.pathname && target.search === window.location.search) {
            setOpenGroupId(null);
          }
        }}
        onNavigate={() => setOpenGroupId(null)}
        aria-current={isHomeActive ? "page" : undefined}
        className={`relative flex min-h-11 min-w-11 items-center justify-center whitespace-nowrap rounded-lg px-2.5 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] ${
          isHomeActive
            ? "bg-blue-50 font-semibold text-[var(--color-primary-dark)]"
            : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
        }`}
      >
        {ADMIN_HOME_ITEM.label}
        <NavigationStatus />
      </Link>
      {ADMIN_NAV_GROUPS.map((group) => {
        const current = isAdminNavGroupActive(pathname, group);
        const isOpen = openGroupId === group.id;
        return (
          <button
            key={group.id}
            ref={(node) => {
              triggers.current[group.id] = node;
            }}
            type="button"
            aria-controls={menuId}
            aria-expanded={isOpen}
            aria-current={current ? "location" : undefined}
            onClick={() => setOpenGroupId((value) => (value === group.id ? null : group.id))}
            className={`flex min-h-11 min-w-0 w-full items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] ${
              current
                ? "bg-blue-50 font-semibold text-[var(--color-primary-dark)]"
                : "font-medium text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
            }`}
          >
            <span>{group.label}</span>
            <span
              aria-hidden="true"
              className={`h-1.5 w-1.5 shrink-0 border-b border-r border-current transition-transform motion-reduce:transition-none ${
                isOpen ? "translate-y-0.5 rotate-225" : "-translate-y-0.5 rotate-45"
              }`}
            />
          </button>
        );
      })}
      <Link
        href={ADMIN_SETTINGS_ITEM.href}
        onClick={() => {
          const target = new URL(ADMIN_SETTINGS_ITEM.href, window.location.href);
          if (target.pathname === window.location.pathname && target.search === window.location.search) {
            setOpenGroupId(null);
          }
        }}
        onNavigate={() => setOpenGroupId(null)}
        aria-label={ADMIN_SETTINGS_ITEM.label}
        title={ADMIN_SETTINGS_ITEM.label}
        aria-current={getAdminNavItemAriaCurrent(pathname, ADMIN_SETTINGS_ITEM)}
        className={`relative flex min-h-11 min-w-11 items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] ${
          isSettingsActive
            ? "bg-blue-50 text-[var(--color-primary-dark)]"
            : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900"
        }`}
      >
        <Settings size={18} aria-hidden="true" />
        <NavigationStatus />
      </Link>
      <div
        id={menuId}
        hidden={!openGroup}
        className="absolute inset-x-2 top-full z-40 mt-1 max-h-[60dvh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg"
      >
        {openGroup && (
          <MenuLinks
            group={openGroup}
            pathname={pathname}
            onNavigate={() => setOpenGroupId(null)}
          />
        )}
      </div>
    </div>
  );
}

function AdminNav({ pathname }: { pathname: string }) {
  const isHomeActive = isAdminNavItemActive(pathname, ADMIN_HOME_ITEM);
  const isSettingsActive = isAdminNavItemActive(pathname, ADMIN_SETTINGS_ITEM);

  return (
    <nav
      aria-label="관리자 메뉴"
      className="sticky top-0 z-40 border-b border-slate-200/80 bg-white lg:top-0 lg:-ml-1 lg:h-[calc(100dvh-4rem)] lg:w-49 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-r lg:border-slate-200/70 lg:bg-transparent xl:w-53"
    >
      <div className="hidden py-6 pl-1 pr-3 lg:block xl:pr-4">
        <Link
          href={ADMIN_HOME_ITEM.href}
          aria-current={isHomeActive ? "page" : undefined}
          className={`relative flex min-h-9 items-center rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] ${
            isHomeActive
              ? "bg-white font-semibold text-[var(--color-primary-dark)] shadow-2xs ring-1 ring-blue-600/15 before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-[var(--color-primary)]"
              : "font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900"
          }`}
        >
          {ADMIN_HOME_ITEM.label}
          <NavigationStatus />
        </Link>
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.id} className="mt-3 border-t border-slate-200/80 pt-3">
            <p className="mb-1.5 pl-3 text-xs font-semibold tracking-wide text-slate-500">
              {group.label}
            </p>
            <MenuLinks group={group} pathname={pathname} />
          </div>
        ))}
        <div className="mt-3 border-t border-slate-200/80 pt-3">
          <Link
            href={ADMIN_SETTINGS_ITEM.href}
            aria-current={getAdminNavItemAriaCurrent(pathname, ADMIN_SETTINGS_ITEM)}
            className={`relative flex min-h-9 items-center gap-2 rounded-lg px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] ${
              isSettingsActive
                ? "bg-white font-semibold text-[var(--color-primary-dark)] shadow-2xs ring-1 ring-blue-600/15 before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-[var(--color-primary)]"
                : "font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            <Settings size={15} className="shrink-0" aria-hidden="true" />
            <span>{ADMIN_SETTINGS_ITEM.label}</span>
            <NavigationStatus />
          </Link>
        </div>
      </div>
      <MobileAdminMenu key={pathname} pathname={pathname} />
    </nav>
  );
}

function PageTabs({
  item,
  pathname,
  tasksListQuery,
}: {
  item: AdminNavItem;
  pathname: string;
  tasksListQuery: string;
}) {
  if (!item.tabs?.length) return null;

  return (
    <nav
      aria-label={`${item.label} 세부 화면`}
      className="mb-4 grid w-full grid-cols-2 gap-1 rounded-xl border border-slate-200/80 bg-slate-100/80 p-1 sm:mb-5 sm:inline-grid sm:w-auto sm:min-w-72"
    >
      {item.tabs.map((tab) => {
        const active = isAdminTabActive(pathname, tab);
        const href = getAdminNavHref(tab.href, tasksListQuery);
        return (
          <Link
            key={tab.href}
            href={href}
            onPointerEnter={() => preloadTabData(tab.href)}
            onFocus={() => preloadTabData(tab.href)}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-h-11 min-w-0 items-center justify-center rounded-lg px-3 py-2 text-center text-sm break-keep transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] sm:px-5 lg:min-h-9 lg:py-1.5 ${
              active
                ? "bg-white font-semibold text-[var(--color-primary-dark)] shadow-sm ring-1 ring-blue-600/15"
                : "font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900"
            }`}
          >
            {tab.label}
            <NavigationStatus />
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminWorkspaceShell({ children }: AdminWorkspaceShellProps) {
  const pathname = usePathname();
  const { access } = useAdminAuthState();
  const [tasksListQuery, setTasksListQuery] = useState("");
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  const activeItem = useMemo(() => getActiveAdminNavItem(pathname), [pathname]);

  useEffect(() => {
    if (!window.location.hash) {
      scrollContainerRef.current?.scrollTo({ top: 0 });
    }
  }, [pathname]);

  return (
    <div className="min-h-screen bg-[linear-gradient(180deg,#f5f8ff_0%,#f8fafc_16%,#f8fafc_100%)] lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden print:h-auto print:overflow-visible max-sm:[&_button]:min-h-11 max-sm:[&_summary]:min-h-11 max-sm:[&_select]:min-h-11 max-sm:[&_input:not([type=checkbox]):not([type=radio])]:min-h-11">
      <DashboardHeader />
      <AdminBrowserPresence />
      <Suspense fallback={null}>
        <TasksQuerySync pathname={pathname} onSync={setTasksListQuery} />
      </Suspense>

      <div
        ref={scrollContainerRef}
        data-workspace-scroll
        className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-gutter:stable] print:overflow-visible"
      >
        <div className="lg:mx-auto lg:flex lg:max-w-[1536px] lg:px-6">
          {access?.isOwner && <AdminNav pathname={pathname} />}
          <div className="min-w-0 flex-1">
            <div
              className={`mx-auto max-w-7xl px-3 py-3 sm:px-6 sm:py-6 ${
                access?.isOwner ? "lg:mx-0 lg:max-w-none lg:px-0 lg:pl-6 xl:pl-8" : "lg:px-0"
              }`}
            >
              {access?.isOwner && activeItem && (
                <PageTabs item={activeItem} pathname={pathname} tasksListQuery={tasksListQuery} />
              )}
              {children}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
