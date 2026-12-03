"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { CLINIC } from "@/lib/constants";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);

  return (
    <html lang="ko">
      <body
        style={{
          fontFamily:
            "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', system-ui, sans-serif",
          backgroundColor: "#FAFBFC",
          color: "#111827",
          margin: 0,
        }}
      >
        <main className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
          <h1
            className="text-4xl font-bold text-gray-900"
            style={{ fontFamily: "'AppleMyungjo', 'Batang', Georgia, serif" }}
          >
            문제가 발생했습니다
          </h1>
          <p className="mt-4 text-gray-600">
            일시적인 오류입니다. 잠시 후 다시 시도해 주세요.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
            <button
              onClick={reset}
              className="rounded-full bg-[#2563EB] px-6 py-3 text-sm font-medium text-white transition-colors hover:bg-[#1D4ED8]"
            >
              다시 시도
            </button>
            <a
              href={CLINIC.phoneHref}
              className="rounded-full border border-gray-200 px-6 py-3 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-50"
            >
              전화 상담 {CLINIC.phone}
            </a>
          </div>
        </main>
      </body>
    </html>
  );
}
