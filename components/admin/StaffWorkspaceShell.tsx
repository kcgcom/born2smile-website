"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { AdminBrowserPresence } from "./AdminBrowserPresence";
import { useAdminAuthState } from "./AdminAuthProvider";
import { DashboardHeader } from "./DashboardHeader";
import { AdminSurface } from "./AdminChrome";
import { STAFF_CLOSURES, STAFF_HOME, STAFF_INSURANCE_FORMS, STAFF_POSTS, STAFF_REVIEW_GUIDE } from "@/lib/admin-access";

const STAFF_NAV = [
  { href: STAFF_HOME, label: "홈" },
  { href: STAFF_CLOSURES, label: "휴진일 설정" },
  { href: STAFF_REVIEW_GUIDE, label: "환자안내" },
  { href: STAFF_POSTS, label: "블로그 공유" },
  { href: STAFF_INSURANCE_FORMS, label: "보험 양식" },
] as const;

export function StaffWorkspaceShell({ children }: { children: React.ReactNode }) {
  const { access } = useAdminAuthState();
  const pathname = usePathname();
  const scrollContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.location.hash) {
      scrollContainerRef.current?.scrollTo({ top: 0 });
    }
  }, [pathname]);

  return <div className="min-h-screen bg-slate-50 lg:flex lg:h-dvh lg:flex-col lg:overflow-hidden print:h-auto print:overflow-visible">
    <AdminBrowserPresence />
    <DashboardHeader staff canReturnToAdmin={access?.isOwner} />
    <div
      ref={scrollContainerRef}
      data-workspace-scroll
      className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:[scrollbar-gutter:stable] print:overflow-visible"
    >
      <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6">
        <AdminSurface tone="white" className="mb-5 p-2">
          <nav aria-label="직원 업무 메뉴" className="grid grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1 sm:flex sm:w-fit">
            {STAFF_NAV.map(({ href, label }) => {
              const current = pathname === href ? "page" : href !== STAFF_HOME && pathname.startsWith(`${href}/`) ? "location" : undefined;
              return (
                <Link key={href} href={href} aria-current={current}
                  className="inline-flex min-h-11 items-center justify-center rounded-lg px-1 text-center text-sm font-semibold text-slate-700 hover:bg-slate-200/70 focus-visible:outline-2 focus-visible:outline-blue-700 aria-[current]:bg-white aria-[current]:text-blue-900 sm:px-4">
                  {label}
                </Link>
              );
            })}
          </nav>
        </AdminSurface>
        {children}
      </div>
    </div>
  </div>;
}
