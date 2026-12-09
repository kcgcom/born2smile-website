"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { Phone, Settings } from "lucide-react";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { MobileMenuButton, MobileMenuPanel, useMobileNavigation } from "@/components/layout/MobileNavigation";
import { closeMobileMenu } from "@/components/layout/mobileMenuEvents";
import { MobileMenuStatusCard } from "@/components/clinic-status/MobileMenuStatusCard";
import { HeaderStatusPopover } from "@/components/clinic-status/HeaderStatusPopover";
import { useAdminAuthState } from "@/components/admin/AdminAuthProvider";
import { STAFF_HOME, STAFF_POSTS } from "@/lib/admin-access";
import { CLINIC, NAV_ITEMS } from "@/lib/constants";
import type { ResolvedSiteClinic } from "@/lib/site-config-supabase";

type HeaderClinic = Pick<ResolvedSiteClinic, "name" | "phone" | "phoneHref">;

export function Header({ clinic = CLINIC }: { clinic?: HeaderClinic }) {
  const pathname = usePathname();
  const isReviewPage = pathname === "/review";
  const { isAdmin, access } = useAdminAuthState();
  const [isScrolled, setIsScrolled] = useState(false);
  const [isBlogEditMode, setIsBlogEditMode] = useState(false);
  const mobileMenu = useMobileNavigation("mobile-menu");
  const mobileClinicName = clinic.name === "서울본치과의원" ? "서울본치과" : clinic.name;
  const headerClinicName = clinic.name === "서울본치과" ? "서울본치과의원" : clinic.name;
  const isStaffOnly = Boolean(access && !access.isOwner);
  const adminHref = isStaffOnly
    ? (pathname.startsWith("/blog") ? STAFF_POSTS : STAFF_HOME)
    : (pathname.startsWith("/blog") ? "/admin/content/posts" : "/admin/operations/overview");
  const showAdminEntry =
    isAdmin
    && !isBlogEditMode
    && !pathname.startsWith("/admin")
    && pathname !== "/staff"
    && !pathname.startsWith("/staff/");

  useEffect(() => {
    const sync = () => {
      setIsBlogEditMode(document.documentElement.dataset.blogEditMode === "1");
    };
    const handleModeChange = (event: Event) => {
      const customEvent = event as CustomEvent<{ active?: boolean }>;
      setIsBlogEditMode(Boolean(customEvent.detail?.active));
    };
    sync();
    window.addEventListener("born2smile:blog-edit-mode", handleModeChange);
    return () => window.removeEventListener("born2smile:blog-edit-mode", handleModeChange);
  }, []);

  useEffect(() => {
    if (isReviewPage) closeMobileMenu();
  }, [isReviewPage]);

  useEffect(() => {
    let ticking = false;
    const syncScroll = () => {
      setIsScrolled(window.scrollY > 8);
    };
    const handleScroll = () => {
      if (!ticking) {
        requestAnimationFrame(() => {
          syncScroll();
          ticking = false;
        });
        ticking = true;
      }
    };
    syncScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = useCallback(
    (href: string) => {
      const isCurrentPage =
        href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
      if (isCurrentPage) {
        const prefersReducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: prefersReducedMotion ? "auto" : "smooth" });
      }
    },
    [pathname]
  );

  return (
    <>
      {/* 본문 바로가기 링크 */}
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[60] focus:rounded-lg focus:bg-[var(--color-primary)] focus:px-4 focus:py-2 focus:text-white"
      >
        본문 바로가기
      </a>

      <header
        className={`fixed top-0 left-0 right-0 z-50 flex max-h-dvh flex-col transition-[background-color,border-color,box-shadow] duration-150 ${
          isScrolled
            ? "bg-[var(--surface)]/95 shadow-sm backdrop-blur-sm border-b border-[var(--color-gold-light)]/30"
            : "bg-transparent"
        }`}
      >
        <div className="w-full shrink-0 px-4 md:px-6">
          <div data-header-container className="mx-auto flex h-18 w-full max-w-7xl items-center gap-2">
          {/* 로고 + 관리자 콘솔 진입 (md+) */}
          <div className="flex min-w-0 shrink-0 items-center gap-3">
            <Link
              href="/"
              className="flex min-h-11 min-w-0 items-center gap-2"
              onClick={() => handleNavClick("/")}
            >
              <Image
                src="/images/Logo_SNU.png"
                alt="서울대학교 엠블럼"
                width={40}
                height={40}
                sizes="(min-width: 768px) 40px, 32px"
                priority
                className="h-8 w-8 shrink-0 md:h-10 md:w-10"
              />
              <span className="shrink-0 whitespace-nowrap text-2xl font-bold tracking-tight text-clinic-emblem">
                <span className="md:hidden">{mobileClinicName}</span>
                <span className="hidden md:inline">{headerClinicName}</span>
              </span>
            </Link>
            {showAdminEntry && (
              <Link
                href={adminHref}
                aria-label="관리자 콘솔"
                title="관리자 콘솔"
                className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-full border border-[var(--border)] bg-[var(--surface)]/90 text-slate-600 shadow-xs backdrop-blur-sm transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 md:inline-flex"
              >
                <Settings size={18} aria-hidden="true" />
              </Link>
            )}
          </div>

          {/* 전역 진료상태 (모바일·태블릿: 우측 정렬 / 데스크톱 lg+: 로고 옆 배치로 nav 위치 고정) */}
          {!isReviewPage && (
            <div className="ml-auto shrink-0 lg:mr-auto lg:ml-1">
              <HeaderStatusPopover clinic={clinic} />
            </div>
          )}

          {/* 데스크톱 네비게이션 + 태블릿 전화 + 모바일 메뉴 */}
          <div className={`flex shrink-0 items-center gap-1 min-[390px]:gap-1.5 ${isReviewPage ? "ml-auto" : ""}`}>
            <nav className="hidden items-center gap-5 lg:flex xl:gap-7" aria-label="메인 메뉴">
              {NAV_ITEMS.map((item) => {
                const isActive =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`whitespace-nowrap text-sm font-medium transition-colors hover:text-[var(--color-primary)] md:text-base ${
                      isActive
                        ? "text-[var(--color-primary)]"
                        : "text-[var(--foreground)]"
                    }`}
                    aria-current={isActive ? "page" : undefined}
                    onClick={() => handleNavClick(item.href)}
                  >
                    {item.label}
                  </Link>
                );
              })}
              <TrackedAnchor
                href={clinic.phoneHref}
                event="header_phone_click"
                properties={{ cta_location: "header_desktop", page_type: "global" }}
                className="inline-flex h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--color-primary)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--color-primary-dark)] md:text-base xl:px-5"
                aria-label={`전화 상담 ${clinic.phone}`}
              >
                <Phone size={16} aria-hidden="true" />
                {clinic.phone}
              </TrackedAnchor>
            </nav>

            {/* 태블릿(md~lg): 전화번호 */}
            <TrackedAnchor
              href={clinic.phoneHref}
              event="header_phone_click"
              properties={{ cta_location: "header_mobile", page_type: "global" }}
              className={`hidden h-11 shrink-0 items-center justify-center gap-1.5 rounded-full px-3 text-sm font-medium transition-colors md:inline-flex lg:hidden ${
                isReviewPage
                  ? "border border-[var(--color-primary)] bg-[var(--surface)] text-[var(--color-primary-dark)] hover:bg-[var(--color-primary)]/5"
                  : "bg-[var(--color-primary)] text-white hover:bg-[var(--color-primary-dark)]"
              }`}
              aria-label={`전화 상담 ${clinic.phone}`}
            >
              <Phone size={16} aria-hidden="true" />
              <span className="whitespace-nowrap">{clinic.phone}</span>
            </TrackedAnchor>

            {!isReviewPage && (
              <div className="lg:hidden">
                <MobileMenuButton menu={mobileMenu} />
              </div>
            )}
          </div>
          </div>
        </div>

        {!isReviewPage && (
          <MobileMenuPanel menu={mobileMenu} pathname={pathname} onNavigate={handleNavClick}>
            <MobileMenuStatusCard onNavigate={() => mobileMenu.setOpen(false)} />
            <TrackedAnchor
              href={clinic.phoneHref}
              event="header_phone_click"
              properties={{ cta_location: "mobile_menu_phone", page_type: "global" }}
              className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full bg-[var(--color-primary)] px-5 py-3 text-base font-medium text-white"
              aria-label={`전화 상담 ${clinic.phone}`}
            >
              <Phone size={18} aria-hidden="true" />
              전화 상담 {clinic.phone}
            </TrackedAnchor>
            {showAdminEntry && (
              <Link
                href={adminHref}
                className="mt-3 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-slate-900 px-5 py-3 text-base font-medium text-white"
                onClick={() => mobileMenu.setOpen(false)}
              >
                <Settings size={18} aria-hidden="true" />
                관리자 페이지
              </Link>
            )}
          </MobileMenuPanel>
        )}
      </header>
    </>
  );
}
