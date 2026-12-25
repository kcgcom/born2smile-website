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
import { CLINIC, NAV_ITEMS } from "@/lib/constants";
import type { ResolvedSiteClinic } from "@/lib/site-config-supabase";

type HeaderClinic = Pick<ResolvedSiteClinic, "name" | "phone" | "phoneHref">;

export function Header({ clinic = CLINIC }: { clinic?: HeaderClinic }) {
  const pathname = usePathname();
  const isReviewPage = pathname === "/review";
  const { isAdmin } = useAdminAuthState();
  const [isScrolled, setIsScrolled] = useState(false);
  const [heroStatusPassed, setHeroStatusPassed] = useState(false);
  const [isBlogEditMode, setIsBlogEditMode] = useState(false);
  const isHomePage = pathname === "/";
  const isHomeStatusHidden = isHomePage && !heroStatusPassed;
  const mobileMenu = useMobileNavigation("mobile-menu");
  const mobileClinicName = clinic.name === "서울본치과의원" ? "서울본치과" : clinic.name;
  const headerClinicName = clinic.name === "서울본치과" ? "서울본치과의원" : clinic.name;
  const adminHref = pathname.startsWith("/blog") ? "/admin/content/posts" : "/admin/operations/overview";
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

  // 홈('/')에서는 중앙 진료상태가 헤더 아래선(72px)을 지나 올라갈 때 헤더 상태를 페이드인한다.
  useEffect(() => {
    if (!isHomePage) return;

    let observer: IntersectionObserver | null = null;
    const rafId = window.requestAnimationFrame(() => {
      const anchor = document.querySelector("[data-hero-status-anchor]");
      if (!anchor) {
        setHeroStatusPassed(window.scrollY > 260);
        return;
      }

      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          setHeroStatusPassed(!entry.isIntersecting && entry.boundingClientRect.bottom <= 72);
        },
        { rootMargin: "-72px 0px 0px 0px", threshold: 0 },
      );
      observer.observe(anchor);
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
    };
  }, [isHomePage]);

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

      {!isReviewPage && mobileMenu.open && (
        <div
          aria-hidden="true"
          data-testid="mobile-menu-backdrop"
          onClick={() => mobileMenu.setOpen(false)}
          className="fixed inset-0 z-[35] bg-slate-900/30 backdrop-blur-[1px] lg:hidden"
        />
      )}

      <header
        className={`fixed top-0 left-0 right-0 z-50 flex max-h-dvh flex-col transition-[background-color,border-color,box-shadow] duration-150 ${
          mobileMenu.open
            ? "bg-[var(--surface)]"
            : isScrolled
              ? "bg-[var(--surface)]/95 shadow-sm backdrop-blur-sm border-b border-[var(--color-gold-light)]/30"
              : isHomePage
                ? "bg-transparent [[data-season-theme='winter-night']_&]:bg-[var(--surface)]/92 [[data-season-theme='winter-night']_&]:backdrop-blur-md [[data-season-theme='winter-night']_&]:shadow-xs [[data-season-theme='spring-blossom']_&]:bg-[var(--surface)]/80 [[data-season-theme='spring-blossom']_&]:backdrop-blur-md [[data-season-theme='summer-ocean']_&]:bg-[var(--surface)]/80 [[data-season-theme='summer-ocean']_&]:backdrop-blur-md [[data-season-theme='autumn-foliage']_&]:bg-[var(--surface)]/82 [[data-season-theme='autumn-foliage']_&]:backdrop-blur-md"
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

          {/* 데스크톱 메인 네비게이션 (lg+) */}
          <nav
            className="ml-auto hidden items-center gap-4 lg:flex xl:gap-6"
            aria-label="메인 메뉴"
          >
            {NAV_ITEMS.map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`inline-flex items-center py-2 whitespace-nowrap text-sm font-medium transition-colors hover:text-[var(--color-primary)] md:text-base ${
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
          </nav>

          {/* 전역 진료상태 + 전화 CTA + 모바일 메뉴 */}
          <div
            className={`ml-auto flex shrink-0 items-center gap-1 min-[390px]:gap-1.5 lg:gap-2 transition-[margin] duration-200 ease-out motion-reduce:transition-none ${
              isReviewPage || isHomeStatusHidden ? "lg:ml-5 xl:ml-7" : "lg:ml-4 xl:ml-5"
            }`}
          >
            {/* 전역 진료상태 (홈 최상단: 중앙 표시 후 스크롤 시 페이드인 / 서브페이지: 상시 표시) */}
            {!isReviewPage && (
              <div className={mobileMenu.open ? "hidden lg:flex lg:items-center" : "flex items-center"}>
                <HeaderStatusPopover desktopSlot hidden={isHomeStatusHidden} />
              </div>
            )}

            {/* 데스크톱(lg+): 전화번호 */}
            <TrackedAnchor
              href={clinic.phoneHref}
              event="header_phone_click"
              properties={{ cta_location: "header_desktop", page_type: "global" }}
              className="hidden h-11 shrink-0 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--color-primary)] px-4 text-sm font-medium text-white transition-colors hover:bg-[var(--color-primary-dark)] md:text-base lg:inline-flex xl:px-5"
              aria-label={`전화 상담 ${clinic.phone}`}
            >
              <Phone size={16} aria-hidden="true" />
              {clinic.phone}
            </TrackedAnchor>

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
            <MobileMenuStatusCard clinic={clinic} onNavigate={() => mobileMenu.setOpen(false)} />
            {showAdminEntry && (
              <Link
                href={adminHref}
                className="mt-2.5 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 motion-reduce:transition-none md:self-start"
                onClick={() => mobileMenu.setOpen(false)}
              >
                <Settings size={16} aria-hidden="true" />
                관리자 페이지
              </Link>
            )}
          </MobileMenuPanel>
        )}
      </header>
    </>
  );
}
