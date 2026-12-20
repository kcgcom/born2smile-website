"use client";

import { MapPin, Phone } from "lucide-react";
import { AdminSurface } from "@/components/admin/AdminChrome";
import { splitClinicLandmarks } from "@/lib/constants";
import type { SiteClinic } from "@/lib/site-config-supabase";
import { AdminErrorState } from "../AdminErrorState";
import { LoadingPlaceholder } from "../shared";
import { useAdminApi } from "../useAdminApi";

export function ClinicInfoEditor() {
  const { data, loading, error, refetch } = useAdminApi<SiteClinic>("/api/admin/site-config/clinic");
  const landmarks = data?.landmarks ?? "";
  const landmarkLines = splitClinicLandmarks(landmarks);

  return (
    <AdminSurface tone="white" role="region" aria-label="병원 정보" className="flex h-full min-w-0 flex-col space-y-4 rounded-2xl p-4 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-[var(--foreground)]">
            {data?.name || "병원 정보"}
          </h2>
          {(data?.nameEn ?? "").trim() && (
            <p className="text-xs text-[var(--muted)]">{data?.nameEn?.trim()}</p>
          )}
        </div>
      </div>

      {loading && !data && <LoadingPlaceholder />}
      {(error || (!loading && !data)) && (
        <AdminErrorState
          message={`병원 정보 조회 실패: ${error ?? "설정 데이터를 불러올 수 없습니다."}`}
          onRetry={refetch}
        />
      )}

      {data && (
        <div className="text-[var(--foreground)]">
          {data.slogan && (
            <p className="mb-3 text-sm text-[var(--muted)]">{data.slogan}</p>
          )}
          <dl className="space-y-1.5 text-sm leading-6">
            <div className="flex items-start gap-2.5">
              <dt className="flex h-6 shrink-0 items-center text-[var(--muted)]">
                <Phone className="size-3.5" aria-hidden="true" />
                <span className="sr-only">전화번호</span>
              </dt>
              <dd className={`min-w-0 break-words tabular-nums ${data.phone ? "font-medium" : "text-[var(--muted)]"}`}>
                {data.phone || "미설정"}
              </dd>
            </div>
            <div className="flex items-start gap-2.5">
              <dt className="flex h-6 shrink-0 items-center text-[var(--muted)]">
                <MapPin className="size-3.5" aria-hidden="true" />
                <span className="sr-only">주소</span>
              </dt>
              <dd className="min-w-0 break-words break-keep">
                <p className={data.address ? "" : "text-[var(--muted)]"}>
                  {data.address || "미설정"}
                </p>
                {landmarkLines.length > 0 && (
                  <p className="mt-0.5 text-xs leading-5 text-[var(--muted)]">
                    {landmarkLines.map((line, index) => (
                      <span key={`${line}-${index}`} className="block">
                        {line}
                      </span>
                    ))}
                  </p>
                )}
              </dd>
            </div>
          </dl>
          <div className="mt-3.5 border-t border-[var(--border)]/80 pt-3.5">
            <dl aria-label="사업자 정보" className="divide-y divide-[var(--border)]/60 text-sm leading-5">
              {[
                { label: "대표자(의사명)", value: data.representative, numeric: false },
                { label: "사업자번호", value: data.businessNumber, numeric: true },
                ...(data.fax ? [{ label: "팩스", value: data.fax, numeric: true }] : []),
              ].map(({ label, value, numeric }) => (
                <div
                  key={label}
                  className="grid grid-cols-[7.25rem_minmax(0,1fr)] items-baseline gap-x-3 py-1.5 first:pt-0 last:pb-0 sm:grid-cols-[8rem_minmax(0,1fr)]"
                >
                  <dt className="font-normal text-[var(--muted)]">{label}</dt>
                  <dd
                    className={`min-w-0 break-words ${numeric ? "tabular-nums" : ""} ${
                      value ? "font-medium text-[var(--foreground)]" : "font-normal text-[var(--muted)]"
                    }`}
                  >
                    {value || "미설정"}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      )}
    </AdminSurface>
  );
}
