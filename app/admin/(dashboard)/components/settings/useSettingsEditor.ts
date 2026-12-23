"use client";

import { useState, useMemo, useEffect, useRef, useCallback } from "react";
import { useDraftRecovery } from "@/hooks/useDraftRecovery";
import { useUnsavedChanges } from "@/hooks/useUnsavedChanges";
import { useAdminApi, useAdminMutation } from "../useAdminApi";

export function useSettingsEditor<T extends object>(endpoint: string, options?: {
  readOnly?: boolean;
  patch?: (form: T) => Partial<T>;
  draftStorageKey?: string;
  onSaved?: () => void;
}) {
  const { readOnly = false, patch, draftStorageKey, onSaved } = options ?? {};
  const { data, loading, error, refetch } = useAdminApi<T>(endpoint);
  const { mutate, loading: saving } = useAdminMutation<{ fallbackSync?: string; cacheRefreshPending?: boolean }>();
  const [formEdits, setFormEdits] = useState<T | null>(null);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [fallbackSyncFailed, setFallbackSyncFailed] = useState(false);
  const [fallbackRetry, setFallbackRetry] = useState<{ error: string | null } | null>(null);
  const [cacheRefreshPending, setCacheRefreshPending] = useState(false);
  const [cacheRetry, setCacheRetry] = useState<{ error: string | null } | null>(null);
  const savingRef = useRef(false);
  const savedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const form = useMemo(() => {
    if (readOnly || !formEdits) return data;
    return patch && data ? { ...data, ...patch(formEdits) } : formEdits;
  }, [readOnly, formEdits, data, patch]);
  const serialize = useCallback((value: T) => JSON.stringify(patch ? patch(value) : value), [patch]);
  const storageKey = draftStorageKey ?? `born2smile-settings-recovery:${endpoint}${patch ? ":patch" : ""}`;
  const recovery = useDraftRecovery(readOnly ? null : form, setFormEdits, storageKey, true, serialize);
  const { dirty, ready, hasConflict, markSaved } = recovery;
  const loadError = error ?? (!loading && data === null ? "설정 데이터가 없습니다. 다시 시도해 주세요." : null);
  useUnsavedChanges(dirty || saving);

  // Background refreshes are clean only when no local edits need preserving.
  useEffect(() => {
    if (ready && !hasConflict && formEdits === null && data) markSaved(data);
  }, [data, formEdits, hasConflict, markSaved, ready]);

  useEffect(() => () => {
    if (savedTimer.current) clearTimeout(savedTimer.current);
  }, []);

  const handleSave = async () => {
    if (readOnly || !form || !data || loadError || hasConflict || !ready || savingRef.current) return;
    savingRef.current = true;
    const submitted = form;
    setSaved(false);
    setSaveError(null);
    setFallbackRetry(null);
    setCacheRetry(null);
    const { data: result, error } = await mutate(endpoint, patch ? "PATCH" : "PUT", patch ? patch(submitted) : submitted);
    savingRef.current = false;
    if (error) {
      setSaveError(error);
    } else {
      // Clear only the submitted version. Inputs typed while PUT was pending
      // must remain editable, dirty, and eligible for a subsequent save.
      setFormEdits((current) => current && serialize(current) !== serialize(submitted) ? current : null);
      markSaved(submitted);
      setFallbackSyncFailed(result?.fallbackSync === "failed");
      setCacheRefreshPending(result?.cacheRefreshPending === true);
      setSaved(true);
      onSaved?.();
      if (savedTimer.current) clearTimeout(savedTimer.current);
      savedTimer.current = setTimeout(() => setSaved(false), 2000);
    }
  };

  const retryFallback = async () => {
    if (readOnly || !fallbackSyncFailed || savingRef.current) return;
    savingRef.current = true;
    const { error } = await mutate(endpoint, "POST");
    savingRef.current = false;
    setFallbackRetry({ error });
    if (!error) setFallbackSyncFailed(false);
  };

  const retryCacheRefresh = async () => {
    if (readOnly || !cacheRefreshPending || savingRef.current) return;
    savingRef.current = true;
    const { error } = await mutate("/api/admin/revalidate", "POST", { target: "site-config" });
    savingRef.current = false;
    setCacheRetry({ error });
    if (!error) setCacheRefreshPending(false);
  };

  const updateForm = (updater: (prev: T) => T) => {
    setSaved(false);
    setFormEdits((prev) => {
      const base = prev ?? data;
      return base ? updater(base) : prev;
    });
  };

  const setField = (key: keyof T) => (value: string) =>
    updateForm((prev) => ({ ...prev, [key]: value }));

  return { form, data, loading, loadError, refetch, saving, saved: saved && !dirty, dirty, recovery, saveError, fallbackSyncFailed, fallbackRetry, retryFallback, cacheRefreshPending, cacheRetry, retryCacheRefresh, handleSave, updateForm, setField };
}
