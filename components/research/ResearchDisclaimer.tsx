export function ResearchDisclaimer({
  maxWidth = "5xl",
}: {
  maxWidth?: "3xl" | "5xl";
}) {
  const widthClass = maxWidth === "3xl" ? "max-w-3xl" : "max-w-5xl";

  return (
    <section className="border-y border-[var(--border)] bg-[var(--background)] py-4">
      <div className={`mx-auto ${widthClass} px-4`}>
        <p className="text-sm leading-relaxed text-[var(--muted)]">
          이 자료는 진료 근거가 되는 학술 연구를 이해하기 쉽게 정리한 일반
          정보입니다. 개별 진단과 치료 계획은 구강 상태에 따라 달라지므로
          담당 치과의사와 상담해 주세요.
        </p>
      </div>
    </section>
  );
}
