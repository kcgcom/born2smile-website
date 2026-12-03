"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

interface WorkspaceScrollAreaProps {
  children: React.ReactNode;
}

function scrollToCurrentHash() {
  const hash = window.location.hash.slice(1);
  if (!hash) return;
  let id = hash;
  try {
    id = decodeURIComponent(hash);
  } catch {
    // 잘못된 인코딩 해시는 원본 문자열로 조회
  }
  document.getElementById(id)?.scrollIntoView();
}

export function WorkspaceScrollArea({ children }: WorkspaceScrollAreaProps) {
  const pathname = usePathname();
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (window.location.hash) {
      const frame = window.requestAnimationFrame(scrollToCurrentHash);
      return () => window.cancelAnimationFrame(frame);
    }
    scrollRef.current?.scrollTo({ top: 0 });
  }, [pathname]);

  return (
    <div
      ref={scrollRef}
      data-workspace-scroll
      className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto print:overflow-visible"
    >
      {children}
    </div>
  );
}
