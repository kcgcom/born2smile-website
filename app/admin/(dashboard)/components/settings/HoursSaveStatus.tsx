import { AdminActionButton } from "@/components/admin/AdminChrome";
import { AdminNotice } from "@/components/admin/AdminNotice";
import { AdminErrorState } from "../AdminErrorState";
import { CacheRefreshNotice } from "./CacheRefreshNotice";
import type { useHoursSettingsEditor } from "./useHoursSettingsEditor";

export function HoursSaveStatus({ editor }: { editor: ReturnType<typeof useHoursSettingsEditor> }) {
  const {
    fallbackSyncFailed,
    fallbackRetry,
    retryFallback,
    cacheRefreshPending,
    cacheRetry,
    retryCacheRefresh,
    saving,
    loadError,
    refetch,
  } = editor;

  return (
    <>
      {fallbackSyncFailed && (
        <div className="space-y-2">
          <AdminNotice tone="warning">
            {fallbackRetry?.error ?? "진료시간은 저장됐지만 장애 대비 사본을 갱신하지 못했습니다."}
          </AdminNotice>
          <AdminActionButton tone="ghost" onClick={retryFallback} disabled={saving} className="min-h-11 px-3">
            사본 다시 동기화
          </AdminActionButton>
        </div>
      )}
      {fallbackRetry && !fallbackRetry.error && <AdminNotice tone="success">장애 대비 사본을 갱신했습니다.</AdminNotice>}
      <CacheRefreshNotice
        pending={cacheRefreshPending}
        retryResult={cacheRetry}
        onRetry={retryCacheRefresh}
        disabled={saving}
        label="진료시간은 저장됐지만 공개 캐시 갱신이 지연되고 있습니다."
      />
      {loadError && <AdminErrorState message={`진료시간 조회 실패: ${loadError}`} onRetry={refetch} />}
    </>
  );
}
