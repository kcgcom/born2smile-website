"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AdminBrowserPresence } from "./AdminBrowserPresence";
import { useAdminAuthState } from "./AdminAuthProvider";
import { DashboardHeader } from "./DashboardHeader";
import { AdminSurface } from "./AdminChrome";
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
      <div className="sticky top-0 z-40 border-b border-slate-200/80 bg-white lg:static lg:border-0 lg:bg-transparent lg:px-6 lg:pt-9">
        <div className="mx-auto max-w-7xl px-2 py-1 sm:px-6 lg:px-0 lg:py-0">
          <AdminSurface tone="white" className="border-0 bg-transparent shadow-none lg:mb-5 lg:rounded-2xl lg:border lg:border-slate-200/80 lg:bg-white lg:p-2 lg:shadow-sm">
            <nav
              aria-label="직원 업무 메뉴"
              className="no-scrollbar flex items-center justify-between gap-1 overflow-x-auto whitespace-nowrap max-[359px]:gap-0.5 sm:justify-start sm:gap-1.5 lg:w-fit lg:rounded-xl lg:bg-slate-100 lg:p-1"
            >
              {STAFF_NAV.map(({ href, label }) => {
                const current = pathname === href ? "page" : href !== STAFF_HOME && pathname.startsWith(`${href}/`) ? "location" : undefined;
                return (
                  <Link
                    key={href}
                    href={href}
                    aria-current={current}
                    className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-center text-[13px] font-medium text-slate-600 transition-colors hover:bg-slate-100/80 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary-dark)] aria-[current]:bg-blue-50 aria-[current]:font-semibold aria-[current]:text-[var(--color-primary-dark)] max-[359px]:px-1 max-[359px]:text-xs sm:px-3.5 sm:text-sm lg:px-4 lg:text-slate-700 lg:hover:bg-slate-200/70 lg:aria-[current]:bg-white lg:aria-[current]:text-blue-900 lg:aria-[current]:shadow-2xs"
                  >
                    {label}
                  </Link>
                );
              })}
            </nav>
          </AdminSurface>
        </div>
      </div>
      <div className="px-3 sm:px-6">
        <div className="mx-auto max-w-7xl py-4 sm:py-6 lg:pt-0 lg:pb-9">
          {children}
        </div>
      </div>
    </WorkspaceScrollArea>
  </div>;
}
