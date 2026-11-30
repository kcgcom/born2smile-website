"use client";

import dynamic from "next/dynamic";
import type { ReactNode } from "react";
import { useAdminAuth } from "@/hooks/useAdminAuth";
import { renderBlocks } from "./BlogPostRenderer";
import { useBlogEditContext } from "./BlogEditProvider";
import type { InlineBlocksPostMeta } from "./InlineBlocksEditorSession";
import { ResearchBlockNotice } from "./ResearchBlockNotice";

const LazyInlineBlocksEditorSession = dynamic(
  () => import("./InlineBlocksEditorSession"),
  {
    ssr: false,
    loading: () => (
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-6 text-center text-sm text-[var(--muted)]">
        편집기를 불러오는 중입니다...
      </div>
    ),
  },
);

export default function InlineBlocksEditor({
  post,
  readOnlyFallback,
}: {
  post: InlineBlocksPostMeta;
  readOnlyFallback?: ReactNode;
}) {
  const isAdmin = useAdminAuth();
  const { isEditMode, blocks, researchNotices } = useBlogEditContext();

  if (isAdmin && isEditMode) {
    // A new editing session must not reuse an index from a saved/split block.
    return <LazyInlineBlocksEditorSession key="edit" post={post} />;
  }

  if (!isAdmin && readOnlyFallback) {
    return <>{readOnlyFallback}</>;
  }

  return (
    <div className="space-y-10" data-blog-reading-root="">
      {renderBlocks(blocks, {
        trackReading: !isAdmin,
        hideResearchCallouts: !isAdmin,
        beforeBlock: isAdmin
          ? (block) => <ResearchBlockNotice block={block} notices={researchNotices} />
          : undefined,
      })}
    </div>
  );
}
