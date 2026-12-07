"use client";

import { AdminActionButton } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { useOwnerWorkspace } from "@/hooks/useWorkspaceHref";

export function CacheRefreshNotice({
  pending,
  retryResult,
  onRetry,
  disabled,
  label = "설정은 저장됐지만 공개 캐시 갱신이 지연되고 있습니다.",
}: {
  pending: boolean;
  retryResult: { error: string | null } | null;
  onRetry: () => void;
  disabled: boolean;
  label?: string;
}) {
  const isOwner = useOwnerWorkspace();

  return (
    <>
      {pending && (
        <div className="space-y-2">
          <AdminNotice tone={retryResult?.error ? "warning" : "info"}>
            {retryResult?.error
              ? `${label} 재갱신 실패: ${retryResult.error}`
              : `${label} 잠시 후 공개 페이지를 확인해 주세요.`}
          </AdminNotice>
          {isOwner && (
            <AdminActionButton tone="dark" onClick={onRetry} disabled={disabled} className="min-h-11 px-3">
              공개 캐시 다시 갱신
            </AdminActionButton>
          )}
        </div>
      )}
      {retryResult && !retryResult.error && (
        <AdminNotice tone="success">공개 캐시를 갱신했습니다.</AdminNotice>
      )}
    </>
  );
}
