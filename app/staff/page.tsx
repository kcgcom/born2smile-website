import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "원내 데스크 이전 안내 | 서울본치과",
  robots: { index: false, follow: false },
};

export default function StaffMovedPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8 shadow-sm">
        <div className="mb-5 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-600 text-sm font-extrabold text-white">
            SB
          </div>
          <div>
            <p className="text-xs font-semibold text-blue-600">서울본치과 원내 시스템 안내</p>
            <h1 className="text-lg font-bold text-slate-900">직원 페이지가 이전되었습니다</h1>
          </div>
        </div>

        <p className="text-sm leading-relaxed text-slate-600">
          후기 안내 발송, 치과 보험 서식 인쇄, 진료시간·휴진·긴급공지 관리는
          <strong className="font-semibold text-slate-900"> 사내망 전용 데스크 콘솔</strong>로 통합되었습니다.
          원내 PC와 모바일(와이파이)에서는 별도 로그인 없이 바로 이용하실 수 있습니다.
        </p>

        <div className="mt-6 space-y-2.5">
          <a
            href="https://desk.born2smile.co.kr"
            className="flex w-full items-center justify-center rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            desk.born2smile.co.kr 열기
          </a>
          <Link
            href="/admin"
            className="flex w-full items-center justify-center rounded-xl border border-slate-200 px-4 py-2.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
          >
            원장 / 관리자 페이지(/admin)로 이동
          </Link>
        </div>

        <p className="mt-5 text-center text-xs text-slate-400">
          기존 /staff 북마크는 새 주소로 변경해 주세요.
        </p>
      </div>
    </main>
  );
}
