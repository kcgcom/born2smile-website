import type { BlogBlock } from "@/lib/blog/types";

export function ResearchBlockNotice({
  block,
  notices,
}: {
  block: BlogBlock;
  notices: Record<string, string>;
}) {
  const notice = block.type === "researchCallout" ? notices[block.href] : undefined;
  return notice ? (
    <p role="note" className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
      {notice}
    </p>
  ) : null;
}
