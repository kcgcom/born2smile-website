"use client";

import { useCallback, useEffect, useRef, useState } from "react";

export type CopyFeedbackState<K = string> = {
  key: K;
  status: "copied" | "failed";
} | null;

export function useCopyFeedback<K = string>(timeoutMs = 2000) {
  const [feedback, setFeedback] = useState<CopyFeedbackState<K>>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const copy = useCallback(async (text: string, key: K) => {
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ key, status: "copied" });
      timerRef.current = setTimeout(() => setFeedback(null), timeoutMs);
      return true;
    } catch {
      setFeedback({ key, status: "failed" });
      return false;
    }
  }, [timeoutMs]);

  return { feedback, copy };
}
