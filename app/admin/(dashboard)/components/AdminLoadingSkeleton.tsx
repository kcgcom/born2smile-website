"use client";

import { AdminSurface } from "@/components/admin/AdminChrome";

interface AdminLoadingSkeletonProps {
  variant: "metrics" | "chart" | "table" | "work-card" | "full";
}

function Bone({ className }: { className?: string }) {
  return <div className={`rounded bg-[var(--border)] motion-safe:animate-pulse ${className ?? ""}`} />;
}

function MetricsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {Array.from({ length: 4 }).map((_, i) => (
        <AdminSurface key={i} tone="white" className="rounded-2xl p-4 text-center">
          <Bone className="mx-auto h-8 w-16" />
          <Bone className="mx-auto mt-2 h-3 w-20" />
        </AdminSurface>
      ))}
    </div>
  );
}

function ChartSkeleton() {
  return (
    <AdminSurface tone="white" className="rounded-2xl p-5">
      <Bone className="mb-4 h-5 w-32" />
      <Bone className="h-32 w-full" />
    </AdminSurface>
  );
}

function TableSkeleton() {
  return (
    <AdminSurface tone="white" className="rounded-2xl p-5">
      <Bone className="mb-4 h-5 w-32" />
      <div className="space-y-2">
        {(["w-full", "w-[85%]", "w-[70%]", "w-[90%]", "w-[60%]"] as const).map((w, i) => (
          <Bone key={i} className={`h-8 ${w}`} />
        ))}
      </div>
    </AdminSurface>
  );
}

export function AdminLoadingSkeleton({ variant }: AdminLoadingSkeletonProps) {
  if (variant === "metrics") return (
    <div role="status">
      <span className="sr-only">지표를 불러오는 중…</span>
      <div aria-hidden="true"><MetricsSkeleton /></div>
    </div>
  );
  if (variant === "chart") return (
    <div role="status">
      <span className="sr-only">차트를 불러오는 중…</span>
      <div aria-hidden="true"><ChartSkeleton /></div>
    </div>
  );
  if (variant === "table") return (
    <div role="status">
      <span className="sr-only">목록을 불러오는 중…</span>
      <div aria-hidden="true"><TableSkeleton /></div>
    </div>
  );
  if (variant === "work-card") return (
    <AdminSurface tone="white" role="status" className="rounded-2xl p-4 sm:p-5">
      <span className="sr-only">작업 목록을 불러오는 중…</span>
      <div aria-hidden="true" className="space-y-3">
        <Bone className="h-4 w-24" />
        <Bone className="h-5 w-3/5" />
        <Bone className="h-4 w-4/5" />
        <Bone className="h-4 w-2/5" />
        <div className="flex gap-2"><Bone className="h-11 w-20" /><Bone className="h-11 w-28" /></div>
      </div>
    </AdminSurface>
  );

  // full: metrics + chart grid + table
  return (
    <div role="status" className="space-y-6">
      <span className="sr-only">화면 데이터를 불러오는 중…</span>
      <div aria-hidden="true" className="space-y-6">
        <MetricsSkeleton />
        <div className="grid gap-6 lg:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <AdminSurface key={i} tone="white" className="rounded-2xl p-5">
              <Bone className="mb-4 h-5 w-32" />
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, j) => (
                  <Bone key={j} className="h-8 w-full" />
                ))}
              </div>
            </AdminSurface>
          ))}
        </div>
      </div>
    </div>
  );
}
