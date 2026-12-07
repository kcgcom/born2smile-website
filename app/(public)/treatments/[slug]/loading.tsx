export default function TreatmentLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[60vh] items-center justify-center"
    >
      <div
        aria-hidden="true"
        className="h-8 w-8 animate-spin motion-reduce:animate-none rounded-full border-2 border-gray-200 border-t-[var(--color-primary)]"
      />
      <span className="sr-only">진료 안내를 불러오는 중입니다.</span>
    </div>
  );
}
