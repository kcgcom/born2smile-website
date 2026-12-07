"use client";

import { AlertCircle } from "lucide-react";
import { AdminActionButton, AdminSurface } from "@/components/admin/AdminChrome";

interface AdminErrorStateProps {
  message: string;
  onRetry?: () => void;
  compact?: boolean;
}

export function AdminErrorState({ message, onRetry, compact = false }: AdminErrorStateProps) {
  if (compact) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
      >
        <div className="flex min-w-0 items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 text-red-500" aria-hidden="true" />
          <p className="min-w-0 break-words">{message}</p>
        </div>
        {onRetry && (
          <AdminActionButton
            onClick={onRetry}
            tone="dark"
            className="min-h-9 shrink-0 px-3 py-1.5 text-xs"
          >
            다시 시도
          </AdminActionButton>
        )}
      </div>
    );
  }

  return (
    <AdminSurface
      tone="white"
      className="flex flex-col items-center gap-3 rounded-2xl border-red-200 bg-red-50/40 px-6 py-10 text-center"
      role="alert"
    >
      <AlertCircle className="h-8 w-8 text-red-400" aria-hidden="true" />
      <p className="text-sm text-red-700">{message}</p>
      {onRetry && (
        <AdminActionButton
          onClick={onRetry}
          tone="primary"
          className="mt-1 px-4"
        >
          다시 시도
        </AdminActionButton>
      )}
    </AdminSurface>
  );
}
