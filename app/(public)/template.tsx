"use client";

import { useEffect, useState, type ReactNode } from "react";

let hasRenderedPublicPage = false;

export default function PublicTemplate({ children }: { children: ReactNode }) {
  const [animate] = useState(() => hasRenderedPublicPage);

  useEffect(() => {
    hasRenderedPublicPage = true;
  }, []);

  return <div className={animate ? "page-fade-enter" : undefined}>{children}</div>;
}
