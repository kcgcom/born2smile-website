"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface UseSyncedSearchQueryOptions {
  urlQuery: string;
  onSyncUrl: (query: string) => void;
  debounceMs?: number;
}

/**
 * URL 쿼리 파라미터(`q`)와 동기화되는 검색 입력 훅.
 *
 * Next.js App Router의 `window.history.replaceState` 패치는 `startTransition`으로
 * `useSearchParams()`를 비동기 갱신하므로, `<input value>`에 `searchParams.get("q")`를
 * 직접 연결하면 한글 IME 조합이 매 자모마다 끊어진다.
 * 입력창은 로컬 `useState`로 동기 제어하고, URL 반영은 디바운스·blur 시점에 수행한다.
 */
export function useSyncedSearchQuery({
  urlQuery,
  onSyncUrl,
  debounceMs = 250,
}: UseSyncedSearchQueryOptions) {
  const [prevUrlQuery, setPrevUrlQuery] = useState(urlQuery);
  const [lastSyncedQuery, setLastSyncedQuery] = useState(urlQuery);
  const [query, setQuery] = useState(urlQuery);
  const [debouncedQuery, setDebouncedQuery] = useState(urlQuery);

  const onSyncUrlRef = useRef(onSyncUrl);
  useEffect(() => {
    onSyncUrlRef.current = onSyncUrl;
  });

  if (urlQuery !== prevUrlQuery) {
    setPrevUrlQuery(urlQuery);
    if (urlQuery !== lastSyncedQuery) {
      setLastSyncedQuery(urlQuery);
      setQuery(urlQuery);
      setDebouncedQuery(urlQuery);
    }
  }

  useEffect(() => {
    if (query === debouncedQuery && query === lastSyncedQuery) return;
    const timer = setTimeout(() => {
      setDebouncedQuery(query);
      if (query !== lastSyncedQuery) {
        setLastSyncedQuery(query);
        onSyncUrlRef.current(query);
      }
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [query, debouncedQuery, lastSyncedQuery, debounceMs]);

  const flush = useCallback((next?: string) => {
    const value = next ?? query;
    if (value !== query) setQuery(value);
    if (value !== debouncedQuery) setDebouncedQuery(value);
    if (value !== lastSyncedQuery) {
      setLastSyncedQuery(value);
      onSyncUrlRef.current(value);
    }
  }, [query, debouncedQuery, lastSyncedQuery]);

  const resetLocal = useCallback((next = "") => {
    setQuery(next);
    setDebouncedQuery(next);
    setLastSyncedQuery(next);
  }, []);

  return {
    query,
    debouncedQuery,
    setQuery,
    flush,
    resetLocal,
  };
}
