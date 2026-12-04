"use client";

import { MapPin, Phone } from "lucide-react";
import { FormField, SectionShell, LoadingPlaceholder } from "../shared";
import { AdminErrorState } from "../AdminErrorState";
import { CacheRefreshNotice } from "./CacheRefreshNotice";
import { useSettingsEditor } from "./useSettingsEditor";
import { formatClinicPhoneInput } from "@/lib/constants";
import type { SiteClinic } from "@/lib/site-config-supabase";

export function ClinicInfoEditor({ readOnly }: { readOnly: boolean }) {
  const {
    form,
    data,
    loading,
    loadError,
    refetch,
    saving,
    saved,
    dirty,
    recovery,
    saveError,
    cacheRefreshPending,
    cacheRetry,
    retryCacheRefresh,
    handleSave,
    updateForm,
  } = useSettingsEditor<SiteClinic>("/api/admin/site-config/clinic", { readOnly });

  const set = (key: keyof SiteClinic) => (value: string) =>
    updateForm((prev) => ({
      ...prev,
      [key]: key === "phone" ? formatClinicPhoneInput(value) : value,
    }));

  if (!form) {
    if (loading && !loadError) return <LoadingPlaceholder />;
    return <AdminErrorState message={`병원 정보 조회 실패: ${loadError ?? "설정 데이터를 불러올 수 없습니다."}`} onRetry={refetch} />;
  }

  return (
    <div role="region" aria-label="병원 정보" className="@container/clinic min-w-0 space-y-4">
      {loadError && <AdminErrorState message={`병원 정보 조회 실패: ${loadError}`} onRetry={refetch} />}
      <CacheRefreshNotice
        pending={cacheRefreshPending}
        retryResult={cacheRetry}
        onRetry={retryCacheRefresh}
        disabled={saving}
        label="병원 정보는 저장됐지만 공개 캐시 갱신이 지연되고 있습니다."
      />
      <SectionShell
        title={data?.name || "병원명 미설정"}
        canEdit={!readOnly}
        description="사이트 전반에 쓰이는 기본 병원 정보를 관리합니다."
        preview={(
          <div className="text-[var(--foreground)]">
            <dl className="space-y-1.5 text-sm leading-6">
              <div className="flex items-start gap-2">
                <dt className="flex h-6 shrink-0 items-center text-slate-700">
                  <Phone className="size-3" aria-hidden="true" />
                  <span className="sr-only">전화번호</span>
                </dt>
                <dd className="min-w-0 break-words tabular-nums">{form.phone || "미설정"}</dd>
              </div>
              <div className="flex items-start gap-2">
                <dt className="flex h-6 shrink-0 items-center text-slate-700">
                  <MapPin className="size-3" aria-hidden="true" />
                  <span className="sr-only">주소</span>
                </dt>
                <dd className="min-w-0 break-words break-keep">{form.address || "미설정"}</dd>
              </div>
            </dl>
          </div>
        )}
        saving={saving}
        saved={saved}
        dirty={dirty}
        recovery={recovery}
        onSave={handleSave}
        saveBlocked={Boolean(loadError)}
        saveError={saveError}
      >
        <div className="grid gap-3 @min-[640px]/clinic:grid-cols-2">
          <FormField
            label="병원명"
            value={form.name}
            onChange={set("name")}
            placeholder="서울본치과의원"
          />
          <FormField
            label="영문명"
            value={form.nameEn}
            onChange={set("nameEn")}
            placeholder="Seoul Born Dental Clinic"
          />
          <div className="@min-[640px]/clinic:col-span-2">
            <FormField
              label="슬로건"
              value={form.slogan}
              onChange={set("slogan")}
              placeholder="정직한 진료, 따뜻한 미소"
            />
          </div>
          <FormField
            label="전화번호"
            value={form.phone}
            onChange={set("phone")}
            placeholder="031-000-0000"
          />
          <FormField
            label="지역"
            value={form.neighborhood}
            onChange={set("neighborhood")}
            placeholder="김포"
          />
          <div className="@min-[640px]/clinic:col-span-2">
            <FormField
              label="주소"
              value={form.address}
              onChange={set("address")}
              placeholder="경기도 김포시 ..."
            />
          </div>
          <div className="@min-[640px]/clinic:col-span-2">
            <FormField
              label="짧은 주소"
              value={form.addressShort}
              onChange={set("addressShort")}
              placeholder="김포시 ..."
            />
          </div>
          <FormField
            label="사업자번호"
            value={form.businessNumber}
            onChange={set("businessNumber")}
            placeholder="000-00-00000"
          />
          <FormField
            label="대표자"
            value={form.representative}
            onChange={set("representative")}
            placeholder="홍길동"
          />
        </div>
      </SectionShell>
    </div>
  );
}
