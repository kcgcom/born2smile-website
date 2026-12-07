"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminBrowserPresence } from "./AdminBrowserPresence";
import { useAdminAuthState } from "./AdminAuthProvider";
import { DashboardHeader } from "./DashboardHeader";
import { WorkspaceScrollArea } from "./WorkspaceScrollArea";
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

  return <div className="min-h-screen bg-[linear-gradient(180deg,#f5f8ff_0%,#f8fafc_16%,#f8fafc_100%)] lg:flex lg:h-dvh lg:min-h-0 lg:flex-col lg:overflow-hidden print:h-auto print:overflow-visible max-sm:[&_summary]:min-h-11 max-sm:[&_select]:min-h-11 max-sm:[&_input:not([type=checkbox]):not([type=radio])]:min-h-11">
    <AdminBrowserPresence />
    <DashboardHeader staff canReturnToAdmin={access?.isOwner} />
    <WorkspaceScrollArea>
      <div className="lg:px-6">
        <div className="lg:mx-auto lg:flex lg:max-w-7xl">
          <nav
            aria-label="직원 업무 메뉴"
            className="sticky top-0 z-40 border-b border-slate-200/80 bg-white lg:top-0 lg:-ml-1 lg:h-[calc(100dvh-4.5rem)] lg:w-53 lg:shrink-0 lg:self-start lg:overflow-y-auto lg:border-b-0 lg:border-r lg:border-slate-200/70 lg:bg-transparent"
          >
            <div className="no-scrollbar mx-auto flex max-w-7xl items-center justify-between gap-1 overflow-x-auto whitespace-nowrap px-2 py-1 max-[359px]:gap-0.5 sm:justify-start sm:gap-1.5 sm:px-6 lg:mx-0 lg:flex-col lg:items-stretch lg:gap-1 lg:overflow-visible lg:py-9 lg:pl-1 lg:pr-3">
              {STAFF_NAV.map(({ href, label }) => {
                const current = pathname === href ? "page" : href !== STAFF_HOME && pathname.startsWith(`${href}/`) ? "location" : undefined;
                const active = Boolean(current);
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={current}
                    className={`relative inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-center text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] max-[359px]:px-1 max-[359px]:text-xs sm:px-3.5 sm:text-sm lg:flex lg:min-h-10 lg:justify-start lg:pr-3 lg:pl-4 lg:text-left lg:text-[15px] ${
                      active
                        ? "bg-blue-50 font-semibold text-[var(--color-primary-dark)] lg:bg-white lg:shadow-2xs lg:ring-1 lg:ring-blue-600/15 lg:before:absolute lg:before:inset-y-2 lg:before:left-0 lg:before:w-0.5 lg:before:rounded-full lg:before:bg-[var(--color-primary)]"
                        : "font-medium text-slate-700 hover:bg-slate-100/80 hover:text-slate-900 lg:hover:bg-white/70"
                    }`}
                  >
                    {label}
                  </Link>
                );
              })}
            </div>
          </nav>
          <div className="min-w-0 flex-1">
            <div className="mx-auto max-w-7xl px-3 py-4 sm:px-6 sm:py-6 lg:mx-0 lg:max-w-none lg:px-0 lg:py-9 lg:pl-6 xl:pl-8">
              {children}
            </div>
          </div>
        </div>
      </div>
    </WorkspaceScrollArea>
  </div>;
}
