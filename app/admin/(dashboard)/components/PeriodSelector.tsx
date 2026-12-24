"use client";

interface PeriodSelectorProps {
  periods: ReadonlyArray<{ value: string; label: string }>;
  selected: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

export function PeriodSelector({
  periods,
  selected,
  onChange,
  disabled = false,
}: PeriodSelectorProps) {
  return (
    <div className="flex flex-row gap-1">
      {periods.map((period) => {
        const isSelected = period.value === selected;
        return (
          <button
            key={period.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(period.value)}
            aria-label={`${period.label} 기간 선택`}
            aria-pressed={isSelected}
            className={`min-h-11 rounded-lg px-3 py-2 text-sm font-medium break-keep transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 disabled:cursor-not-allowed disabled:opacity-50 lg:min-h-9 lg:py-1.5 ${
              isSelected
                ? "bg-[var(--color-primary)] text-white"
                : "bg-[var(--background)] text-[var(--muted)] hover:bg-[var(--border)]"
            }`}
          >
            {period.label}
          </button>
        );
      })}
    </div>
  );
}
