"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, HelpCircle } from "lucide-react";

interface InsurerFormInfo {
  insurer: string;
  forms: {
    title: string;
    officialUrl: string | null;
  }[];
}

const INSURERS_IN_CLINIC: InsurerFormInfo[] = [
  {
    insurer: "삼성화재",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.samsungfire.com/v2/html/customer/13/G_030_010_010.html",
      },
    ],
  },
  {
    insurer: "현대해상",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.hi.co.kr/serviceAction.do?menuId=100631",
      },
    ],
  },
  {
    insurer: "DB손해보험",
    forms: [
      {
        title: "치아보험 전용 치료확인서",
        officialUrl: "https://www.idbins.com/pc/bizxpress/ct/dc/FWCUSV1301.shtm",
      },
    ],
  },
  {
    insurer: "KB손해보험",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.kbinsure.co.kr/ceo/CG604010311.ec",
      },
    ],
  },
  {
    insurer: "라이나생명",
    forms: [
      {
        title: "치과치료확인서 (임플란트·브릿지·틀니)",
        officialUrl: "https://www.lina.co.kr/cms/upload/upload/docs/claim/exam/A0294.pdf",
      },
      {
        title: "치과치료확인서 (충전·크라운)",
        officialUrl: "https://www.lina.co.kr/cms/upload/upload/docs/claim/exam/A0294.pdf",
      },
    ],
  },
  {
    insurer: "라이나손해보험",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.chubb.com/kr-kr/claims/dental-insurance.html",
      },
    ],
  },
  {
    insurer: "AIA생명",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.aia.co.kr/ko/customer-support/customer-guide/forms/claims.html",
      },
    ],
  },
  {
    insurer: "AXA손해보험",
    forms: [
      {
        title: "치과 치료확인서",
        officialUrl: "https://www.axa.co.kr/AsianPlatformInternet/doc/internet/dental_treatment_verification.pdf",
      },
    ],
  },
  {
    insurer: "신한라이프",
    forms: [
      {
        title: "치아치료확인서",
        officialUrl: "https://www.shinhanlife.co.kr/hp/cdhf0020t02.do",
      },
    ],
  },
  {
    insurer: "우체국보험",
    forms: [
      {
        title: "치과 진료확인서",
        officialUrl: "https://m.epostlife.go.kr/PYIMRD0002.do",
      },
    ],
  },
  {
    insurer: "하나생명",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://hanalife.co.kr/csc/accidentGuideRenew/accidentReason_5.do",
      },
    ],
  },
  {
    insurer: "흥국화재",
    forms: [
      {
        title: "치과치료확인서",
        officialUrl: "https://www.heungkukfire.co.kr/FRW/helpdesk/docInfoTemplate.do",
      },
    ],
  },
];

export function InsurerLookupCard() {
  const [selected, setSelected] = useState<string>(INSURERS_IN_CLINIC[0].insurer);

  const matched = INSURERS_IN_CLINIC.find((item) => item.insurer === selected) ?? null;

  return (
    <div className="rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5 shadow-2xs">
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-bold text-[var(--foreground)] md:text-lg">
            원내 구비 치아보험 양식 확인
          </h2>
          <p className="mt-0.5 text-xs text-[var(--muted)] break-keep sm:text-sm">
            가입하신 보험사를 선택하면 치과에 전용 양식이 구비되어 있는지 바로 확인하실 수 있습니다.
          </p>
        </div>
        <span className="mt-1 inline-flex w-fit shrink-0 items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 sm:mt-0">
          {INSURERS_IN_CLINIC.length}개 보험사 구비
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {INSURERS_IN_CLINIC.map(({ insurer }) => {
          const isSelected = selected === insurer;
          return (
            <button
              key={insurer}
              type="button"
              onClick={() => setSelected(insurer)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                isSelected
                  ? "border-[var(--color-primary)] bg-[var(--color-primary)] text-white"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:border-[var(--color-primary)]/50 hover:bg-blue-50/50"
              }`}
            >
              {insurer}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSelected("OTHER")}
          className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
            selected === "OTHER"
              ? "border-slate-700 bg-slate-700 text-white"
              : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted)] hover:border-slate-400"
          }`}
        >
          목록에 없는 보험사
        </button>
      </div>

      {matched ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex items-start gap-2.5">
            <CheckCircle2
              className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-emerald-950 break-keep">
                {matched.insurer} 전용 양식이 원내에 구비되어 있습니다.
              </p>
              <p className="mt-1 text-xs leading-relaxed text-emerald-900/80 break-keep">
                별도로 양식을 출력해 오지 않으셔도 데스크에 말씀해 주시면 바로 준비해 드립니다.
              </p>
              <ul className="mt-3 space-y-1.5">
                {matched.forms.map((form) => (
                  <li
                    key={form.title}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white/80 px-3 py-2 text-xs"
                  >
                    <span className="font-semibold text-[var(--foreground)]">{form.title}</span>
                    {form.officialUrl && (
                      <a
                        href={form.officialUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-[var(--color-primary)] hover:underline"
                      >
                        보험사 공식 안내
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      ) : (
        <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50/70 p-4">
          <div className="flex items-start gap-2.5">
            <HelpCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-amber-600"
              aria-hidden="true"
            />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-bold text-amber-950 break-keep">
                목록에 없는 보험사도 청구가 가능합니다.
              </p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900/85 break-keep">
                가입하신 보험사 앱·고객센터에서 전용 치과치료확인서 양식을 내려받아 출력해 오시거나, 치과 기본 진료확인서·세부내역서로 대체 청구 가능한지 먼저 확인해 주세요.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
