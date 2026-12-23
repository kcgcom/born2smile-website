"use client";

import { useState } from "react";
import { CheckCircle2, ExternalLink, HelpCircle } from "lucide-react";
import type { InsurerFormInfo } from "@/lib/insurance-insurers";

export function InsurerLookupCard({ insurers }: { insurers: InsurerFormInfo[] }) {
  const [selected, setSelected] = useState<string>(insurers[0]?.insurer ?? "OTHER");

  const matched = insurers.find((item) => item.insurer === selected) ?? null;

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
        <span className="mt-1 inline-flex w-fit shrink-0 items-center whitespace-nowrap rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 sm:mt-0">
          {insurers.length}개 보험사 구비
        </span>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {insurers.map(({ insurer }) => {
          const isSelected = selected === insurer;
          return (
            <button
              key={insurer}
              type="button"
              aria-pressed={isSelected}
              onClick={() => setSelected(insurer)}
              className={`min-h-[40px] rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)] sm:py-1.5 sm:text-sm ${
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
          aria-pressed={selected === "OTHER"}
          onClick={() => setSelected("OTHER")}
          className={`min-h-[40px] rounded-full border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-slate-700 sm:py-1.5 sm:text-sm ${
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
                        className="-my-1 inline-flex items-center gap-1 rounded-md px-1.5 py-1 font-medium text-[var(--color-primary)] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-primary)]"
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
