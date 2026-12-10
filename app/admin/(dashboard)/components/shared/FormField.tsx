"use client";

import { useId } from "react";

export function FormField({
  label,
  value,
  onChange,
  placeholder,
  type = "text",
  invalid = false,
  describedBy,
  multiline = false,
  rows = 3,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  type?: string;
  invalid?: boolean;
  describedBy?: string;
  multiline?: boolean;
  rows?: number;
}) {
  const id = useId();
  const controlClassName =
    "w-full min-w-0 flex-1 rounded-lg border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm text-[var(--foreground)] placeholder:text-[var(--muted-light)] focus:border-[var(--color-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--color-primary)]/15 aria-[invalid=true]:border-red-500";

  return (
    <div
      className={`flex min-w-0 flex-col gap-2 rounded-xl bg-[var(--background)]/85 px-3 py-3 sm:flex-row sm:gap-3 ${
        multiline ? "sm:items-start" : "sm:items-center"
      }`}
    >
      <label
        htmlFor={id}
        className={`w-28 shrink-0 text-sm font-medium text-[var(--muted)] ${multiline ? "sm:pt-2" : ""}`}
      >
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          rows={rows}
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={`${controlClassName} resize-y leading-relaxed`}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={controlClassName}
        />
      )}
    </div>
  );
}
