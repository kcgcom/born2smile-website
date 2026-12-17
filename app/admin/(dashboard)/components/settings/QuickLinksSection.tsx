"use client";

import { CalendarCheck, MapPin, MessageCircle, Star, type LucideIcon } from "lucide-react";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { LINKS } from "@/lib/constants";

const QUICK_LINKS: ReadonlyArray<{ label: string; href: string; icon: LucideIcon }> = [
  {
    label: "네이버 플레이스 관리",
    href: "https://new.smartplace.naver.com/",
    icon: MapPin,
  },
  {
    label: "네이버 예약 관리",
    href: "https://partner.booking.naver.com/",
    icon: CalendarCheck,
  },
  {
    label: "Google 리뷰 관리",
    href: "https://business.google.com/",
    icon: Star,
  },
  {
    label: "네이버 리뷰 보기",
    href: "https://m.place.naver.com/hospital/698879488/review/visitor",
    icon: Star,
  },
  {
    label: "카카오비즈니스 관리",
    href: "https://business.kakao.com/space/198921/dashboard",
    icon: MessageCircle,
  },
  {
    label: "카카오맵 매장 보기",
    href: LINKS.kakaoMap,
    icon: MapPin,
  },
];

export function QuickLinksSection() {
  return (
    <AdminSurface tone="white" className="rounded-2xl p-3.5 sm:p-6">
      <div className="mb-2.5 flex flex-wrap items-center gap-2 sm:mb-4">
        <h2 className="text-base font-bold text-[var(--foreground)] sm:text-lg">빠른 링크</h2>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 lg:grid-cols-6">
        {QUICK_LINKS.map((link) => (
          <a
            key={link.label}
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            className="flex min-h-11 items-center gap-2 rounded-xl border border-[var(--border)] bg-[var(--background)]/85 px-3 py-2 text-left transition-colors hover:border-[var(--color-primary)] hover:bg-[var(--background)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] sm:flex-col sm:justify-center sm:rounded-2xl sm:p-4 sm:text-center"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--background)] text-[var(--muted)] sm:h-10 sm:w-10" aria-hidden="true">
              <link.icon className="h-4 w-4 sm:h-5 sm:w-5" />
            </span>
            <span className="min-w-0 text-xs font-medium leading-tight break-keep text-[var(--foreground)]">
              {link.label}
              <span className="sr-only"> (새 창에서 열림)</span>
            </span>
          </a>
        ))}
      </div>
    </AdminSurface>
  );
}
