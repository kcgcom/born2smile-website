"use client";

import { MapPin, Phone } from "lucide-react";
import { FormField, SectionShell, LoadingPlaceholder } from "../shared";
import { AdminErrorState } from "../AdminErrorState";
import { CacheRefreshNotice } from "./CacheRefreshNotice";
import { useSettingsEditor } from "./useSettingsEditor";
import { formatClinicPhoneInput } from "@/lib/constants";
import { splitInsurancePrintPhone } from "@/lib/insurance-form-print-fields";
import type { AdminSiteClinic } from "@/lib/site-config-supabase";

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
  } = useSettingsEditor<AdminSiteClinic>("/api/admin/site-config/clinic", { readOnly });

  const set = (key: keyof AdminSiteClinic) => (value: string) =>
    updateForm((prev) => ({
      ...prev,
      [key]: key === "phone" || key === "insurancePhone" ? formatClinicPhoneInput(value) : value,
    }));

  if (!form) {
    if (loading && !loadError) return <LoadingPlaceholder />;
    return <AdminErrorState message={`병원 정보 조회 실패: ${loadError ?? "설정 데이터를 불러올 수 없습니다."}`} onRetry={refetch} />;
  }

  const insurancePhone = form.insurancePhone ?? "";
  const licenseNumber = form.licenseNumber ?? "";
  const institutionNumber = form.institutionNumber ?? "";
  const invalidInsurancePhone = Boolean(insurancePhone.trim()) && !splitInsurancePrintPhone(insurancePhone);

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
        description="사이트 전반과 보험서류 기입에 쓰이는 병원 정보를 관리합니다."
        preview={(
          <div className="text-[var(--foreground)]">
            <dl className="space-y-1.5 text-sm leading-6">
              <div className="flex items-start gap-2.5">
                <dt className="flex h-6 shrink-0 items-center text-[var(--muted)]">
                  <Phone className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">전화번호</span>
                </dt>
                <dd className={`min-w-0 break-words tabular-nums ${form.phone ? "font-medium" : "text-[var(--muted)]"}`}>
                  {form.phone || "미설정"}
                </dd>
              </div>
              <div className="flex items-start gap-2.5">
                <dt className="flex h-6 shrink-0 items-center text-[var(--muted)]">
                  <MapPin className="size-3.5" aria-hidden="true" />
                  <span className="sr-only">주소</span>
                </dt>
                <dd className={`min-w-0 break-words break-keep ${form.address ? "" : "text-[var(--muted)]"}`}>
                  {form.address || "미설정"}
                </dd>
              </div>
            </dl>
            <div className="mt-4 rounded-xl border border-[var(--border)]/70 bg-slate-50/75 p-3 sm:p-4">
              <p className="mb-2.5 text-sm font-semibold text-[var(--foreground)]">보험서류 기입정보</p>
              <dl className="divide-y divide-[var(--border)]/70 text-sm leading-5">
                {[
                  { label: "대표자(의사명)", value: form.representative, numeric: false },
                  { label: "면허번호", value: licenseNumber, numeric: true },
                  { label: "사업자번호", value: form.businessNumber, numeric: true },
                  { label: "요양기관번호", value: institutionNumber, numeric: true },
                  { label: "보험서류 전화번호", value: insurancePhone, numeric: true },
                ].map(({ label, value, numeric }) => (
                  <div
                    key={label}
                    className="grid grid-cols-[6.875rem_minmax(0,1fr)] items-baseline gap-x-2 py-1.5 first:pt-0 last:pb-0 @min-[340px]/clinic:grid-cols-[7.25rem_minmax(0,1fr)] @min-[340px]/clinic:gap-x-3 @min-[420px]/clinic:grid-cols-[8rem_minmax(0,1fr)]"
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
        saving={saving}
        saved={saved}
        dirty={dirty}
        recovery={recovery}
        onSave={handleSave}
        saveBlocked={Boolean(loadError) || invalidInsurancePhone}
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
        <div className="mt-4 border-t border-[var(--border)] pt-4">
          <p className="text-sm font-semibold text-[var(--foreground)]">보험서류 기입정보</p>
          <p className="mt-0.5 text-xs text-[var(--muted)]">
            치과보험 진료확인서에 기본 기입됩니다. 병원명·대표자·사업자번호는 위 기본 정보를 함께 사용합니다.
          </p>
          <div className="mt-3 grid gap-3 @min-[640px]/clinic:grid-cols-2">
            <div className="@min-[640px]/clinic:col-span-2">
              <FormField
                label="보험서류 전화번호"
                type="tel"
                value={insurancePhone}
                onChange={set("insurancePhone")}
                placeholder="070-4633-6940"
                invalid={invalidInsurancePhone}
                describedBy={invalidInsurancePhone ? "clinic-insurance-phone-error" : undefined}
              />
              {invalidInsurancePhone && (
                <p id="clinic-insurance-phone-error" role="alert" className="mt-1 px-1 text-xs text-red-700">
                  070-4633-6940과 같은 지역·인터넷 번호 형식으로 입력해 주세요.
                </p>
              )}
            </div>
            <FormField
              label="면허번호"
              value={licenseNumber}
              onChange={set("licenseNumber")}
              placeholder="28144"
            />
            <FormField
              label="요양기관번호"
              value={institutionNumber}
              onChange={set("institutionNumber")}
              placeholder="3157-5960"
            />
          </div>
        </div>
      </SectionShell>
    </div>
  );
}
