import { Fragment } from "react";
import { isReadingBlock } from "@/lib/blog/reading";
import { blogCardAttributes } from "@/lib/blog/card-tracking";
import Link from "next/link";
import Image from "next/image";
import { ArrowUpRight, BookOpenText, FlaskConical } from "lucide-react";
import type { BlogBlock } from "@/lib/blog";
import type { BlogCitation } from "@/lib/blog/types";
import { getBlogCitations } from "@/lib/blog/citations";
import { CitationText, CitationReferences, CitationSourceButtons } from "./BlogCitations";

// ----------------------------------------------------------------
// 블로그 포스트 렌더 유틸리티
// 공개 페이지(/blog/[category]/[slug])와 관리자 프리뷰 페이지 공유
// ----------------------------------------------------------------

const FAQ_TITLE = "자주 묻는 질문";

function isFaqTitle(block: BlogBlock | undefined): boolean {
  return block?.type === "heading" && /자주\s*묻는\s*질문|\bFAQ\b|Q\s*&\s*A/i.test(block.text);
}

function startsFaqGroup(blocks: BlogBlock[], index: number): boolean {
  return blocks[index].type === "faq" && blocks[index - 1]?.type !== "faq";
}

export function getHeadingList(post: { blocks: BlogBlock[] }): string[] {
  const ids = computeHeadingIds(post.blocks);
  return post.blocks.flatMap((block, index) => ids[index]
    ? [block.type === "heading" ? block.text : FAQ_TITLE]
    : []);
}

function isExternalHref(href: string): boolean {
  return /^https?:\/\//.test(href);
}

function getReferenceSource(
  href: string,
): { label: string; host: string; isOfficial: boolean } | null {
  try {
    const { hostname } = new URL(href);
    const normalized = hostname.replace(/^www\./, "");

    if (normalized === "pubmed.ncbi.nlm.nih.gov")
      return { label: "PubMed", host: normalized, isOfficial: true };
    if (normalized === "pmc.ncbi.nlm.nih.gov")
      return { label: "PMC", host: normalized, isOfficial: true };
    if (normalized.includes("nhs.uk"))
      return { label: "NHS", host: normalized, isOfficial: true };
    if (normalized.includes("fda.gov"))
      return { label: "FDA", host: normalized, isOfficial: true };
    if (
      normalized.includes("mouthhealthy.org") ||
      normalized.includes("ada.org")
    )
      return { label: "ADA", host: normalized, isOfficial: true };
    if (normalized.includes("aapd.org"))
      return { label: "AAPD", host: normalized, isOfficial: true };
    if (normalized.includes("iadt-dentaltrauma.org"))
      return { label: "IADT", host: normalized, isOfficial: true };
    if (normalized.includes("diabetes.org"))
      return { label: "미국당뇨병학회", host: normalized, isOfficial: true };

    return { label: "외부 자료", host: normalized, isOfficial: false };
  } catch {
    return null;
  }
}

// Renders a single block without a React key (caller supplies key).
// Used by both renderBlocks (list) and InlineBlocksEditor (single-block display).
export function renderSingleBlock(
  block: BlogBlock,
  headingId?: string,
  references: BlogCitation[] = getBlogCitations([block]),
  trackingGroup = "manual",
): React.ReactElement | null {
  switch (block.type) {
    case "heading": {
      const HeadingTag = block.level === 3 ? "h3" : "h2";
      return (
        <div id={headingId} className="pt-4">
          <HeadingTag className="font-headline mb-4 text-xl font-bold leading-snug text-[var(--foreground)] md:text-3xl">
            {block.text}
          </HeadingTag>
        </div>
      );
    }
    case "paragraph":
      return (
        <>
          <p className="text-base leading-relaxed text-[var(--foreground)] md:text-lg md:leading-[1.75]">
            <CitationText text={block.text} citations={block.citations} references={references} />
          </p>
          <CitationSourceButtons text={block.text} citations={block.citations} references={references} />
        </>
      );
    case "list": {
      const ListTag = block.style === "number" ? "ol" : "ul";
      return (
        <ListTag
          className={`space-y-2 pl-5 text-base leading-relaxed text-[var(--foreground)] md:text-lg md:leading-[1.75] ${
            block.style === "number" ? "list-decimal" : "list-disc"
          }`}
        >
          {block.items.map((item, idx) => (
            <li key={`${item}-${idx}`}>{item}</li>
          ))}
        </ListTag>
      );
    }
    case "faq":
      return (
        <div id={headingId} className="min-w-0">
          <h3 className="mb-3 flex items-baseline gap-3 text-lg font-semibold leading-relaxed text-[var(--foreground)] md:text-xl">
            <span aria-hidden="true" className="shrink-0 text-sm font-bold text-[var(--color-primary)]">Q</span>
            <span className="min-w-0 break-keep [overflow-wrap:anywhere]">{block.question}</span>
          </h3>
          <p className="break-keep pl-6 text-base leading-relaxed text-[var(--foreground)] [overflow-wrap:anywhere] md:text-lg md:leading-[1.75]">
            <CitationText text={block.answer} citations={block.citations} references={references} />
          </p>
        </div>
      );
    case "image":
      if (block.hidden) return null;
      return (
        <figure className="my-12 space-y-3 md:my-14">
          <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--background)]">
            <Image
              src={block.src}
              alt={block.decorative ? "" : (block.alt || "")}
              width={block.width ?? 1200}
              height={block.height ?? 1200}
              sizes="(max-width: 768px) 100vw, 768px"
              className="h-auto w-full object-cover"
            />
          </div>
          {block.caption?.trim() && (
            <figcaption className="text-sm leading-relaxed text-[var(--muted)]">
              {block.caption.trim()}
            </figcaption>
          )}
        </figure>
      );
    case "relatedLinks": {
      const items = block.items.filter((item) => !references.some((reference) => (
        reference.researchHref?.split("#")[0] === item.href
      )));
      if (!items.length) return null;
      const allExternal = items.every((item) =>
        isExternalHref(item.href),
      );
      const hasExternal = items.some((item) => isExternalHref(item.href));
      const sectionTitle = allExternal ? "공식 참고 자료" : "함께 읽으면 좋은 글";
      const sectionClasses = allExternal
        ? "rounded-2xl border border-blue-100 bg-blue-50/50 p-5"
        : "rounded-2xl border border-[var(--border)] bg-[var(--background)] p-5";

      return (
        <div className={sectionClasses}>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <div className="flex items-center gap-2">
              {allExternal && (
                <BookOpenText className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
              )}
              <h2 className="font-headline text-lg font-bold text-[var(--foreground)] md:text-xl">
                {sectionTitle}
              </h2>
            </div>
            {hasExternal && (
              <p className="text-xs text-[var(--muted)]">외부 참고 자료는 새 창에서 열립니다.</p>
            )}
          </div>
          <div className="space-y-3">
            {items.map((item, position) => {
              const external = isExternalHref(item.href);
              const source = external ? getReferenceSource(item.href) : null;
              const cardClasses = external
                ? "block rounded-xl border border-blue-100 bg-[var(--surface)] p-4 transition-all hover:border-[var(--color-primary)]/30 hover:shadow-sm"
                : "block rounded-xl bg-[var(--surface)] p-4 transition-shadow hover:shadow-sm";

              return (
                <Link
                  {...blogCardAttributes(item.href, "related_manual", position + 1, trackingGroup)}
                  key={item.href}
                  href={item.href}
                  target={external ? "_blank" : undefined}
                  rel={external ? "noopener noreferrer" : undefined}
                  className={cardClasses}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        {source && (
                          <div className="mb-2 flex items-center gap-2 text-xs">
                            <span className="rounded-full bg-sky-100 px-2 py-1 font-medium text-sky-800">
                              {source.label}
                            </span>
                            <span className="truncate text-[var(--muted)]">
                              {source.host}
                            </span>
                          </div>
                        )}
                        <p className="font-semibold text-[var(--foreground)]">{item.title}</p>
                      </div>
                      {external && (
                        <>
                          <ArrowUpRight
                            className="mt-0.5 h-4 w-4 shrink-0 text-sky-700"
                            aria-hidden="true"
                          />
                          <span className="sr-only">(새 창)</span>
                        </>
                      )}
                    </div>
                    {item.description && (
                      <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">
                        {item.description}
                      </p>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      );
    }
    case "table":
      return (
        <div className="rounded-2xl border border-[var(--border)] md:overflow-x-auto">
          <div className="divide-y divide-[var(--border)] md:hidden">
            {block.rows.map((row, rowIndex) => (
              <dl key={rowIndex} className="space-y-3 px-4 py-4 text-sm leading-relaxed break-keep [overflow-wrap:anywhere]">
                {row.map((cell, columnIndex) => (
                  <div key={columnIndex}>
                    <dt className={columnIndex === 0 ? "sr-only" : "font-medium text-[var(--muted)]"}>
                      {block.headers[columnIndex] || `${columnIndex + 1}번째 항목`}
                    </dt>
                    <dd className={columnIndex === 0 ? "text-base font-semibold" : undefined}>{cell}</dd>
                  </div>
                ))}
              </dl>
            ))}
          </div>
          <table className="hidden w-full text-sm text-left md:table">
            <thead className="bg-blue-50 text-[var(--foreground)]">
              <tr>
                {block.headers.map((header, i) => (
                  <th key={i} scope="col" className="px-4 py-3 font-semibold whitespace-nowrap">
                    {header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] bg-[var(--surface)]">
              {block.rows.map((row, ri) => (
                <tr key={ri} className="hover:bg-[var(--background)]">
                  {row.map((cell, ci) => (
                    <td key={ci} className={`px-4 py-3 text-[var(--foreground)] leading-relaxed ${ci === 0 ? "font-medium text-[var(--foreground)] whitespace-nowrap" : ""}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "researchCallout":
      return (
        <div className="rounded-2xl border border-blue-100 bg-blue-50/50 p-5">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[var(--color-primary)]/10">
              <FlaskConical className="h-4 w-4 text-[var(--color-primary)]" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="font-headline mb-1.5 text-lg font-bold text-[var(--foreground)] md:text-xl">
                {block.title}
              </h2>
              <p className="mb-4 text-base leading-relaxed text-[var(--muted)]">
                {block.description}
              </p>
              <Link
                href={block.href}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full bg-[var(--color-primary)] px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-[var(--color-primary-dark)]"
              >
                {block.linkText}
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
        </div>
      );
    default:
      return null;
  }
}

export function computeHeadingIds(blocks: BlogBlock[]): (string | undefined)[] {
  let headingIndex = -1;
  return blocks.map((block, index) =>
    block.type === "heading" || (startsFaqGroup(blocks, index) && !isFaqTitle(blocks[index - 1]))
      ? `section-${++headingIndex}` : undefined,
  );
}

interface RenderBlocksOptions {
  trackReading?: boolean;
  beforeBlock?: (block: BlogBlock) => React.ReactNode;
  hideResearchCallouts?: boolean;
}

export function renderBlocks(blocks: BlogBlock[], options: RenderBlocksOptions = {}) {
  const headingIds = computeHeadingIds(blocks);
  const references = getBlogCitations(blocks);
  const content: React.ReactNode[] = [];

  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    const hasTitle = isFaqTitle(block) && blocks[index + 1]?.type === "faq";
    if (block.type === "faq" || hasTitle) {
      const start = index;
      const title = hasTitle && block.type === "heading" ? block.text : FAQ_TITLE;
      const headingId = headingIds[index];
      if (hasTitle) index++;
      const items: React.ReactNode[] = [];
      for (; index < blocks.length && blocks[index].type === "faq"; index++) {
        items.push(
          <div key={`faq-${index}`} className="py-6 first:pt-0 last:pb-0 md:py-7">
            {options.beforeBlock?.(blocks[index])}
            {renderSingleBlock(blocks[index], undefined, references)}
          </div>,
        );
      }
      index--;
      content.push(
        <section data-reading-block={options.trackReading ? "" : undefined} key={`block-${start}`} id={headingId} aria-labelledby={`${headingId}-title`} className="scroll-mt-28 pt-4">
          {hasTitle && options.beforeBlock?.(block)}
          <h2 id={`${headingId}-title`} className="font-headline mb-6 text-xl font-bold leading-snug text-[var(--foreground)] md:mb-8 md:text-3xl">
            {title}
          </h2>
          <div className="divide-y divide-[var(--border)]">{items}</div>
        </section>,
      );
      continue;
    }
    if (options.hideResearchCallouts && block.type === "researchCallout") continue;
    const rendered = (
      <Fragment key={`block-${index}`}>
        {options.beforeBlock?.(block)}
        {renderSingleBlock(block, headingIds[index], references, String(index + 1))}
      </Fragment>
    );
    content.push(options.trackReading && isReadingBlock(block)
      ? <div key={`block-${index}`} data-reading-block="">{rendered}</div>
      : rendered);
  }
  return <>{content}<CitationReferences references={references} /></>;
}
