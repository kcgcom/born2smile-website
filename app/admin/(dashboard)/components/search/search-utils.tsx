import { getSearchPagePath } from "@/lib/search-page";
import type { BlogCategorySlug } from "@/lib/blog/types";
import { getCategoryLabel, isBlogCategorySlug } from "@/lib/blog/category-slugs";
import type {
  QueryActionRecommendation,
  SearchConsoleData,
  SearchMetricRow,
} from "./search-types";

// ---------------------------------------------------------------
// Constants
// ---------------------------------------------------------------

export const DEFAULT_SORT_DIRECTION = {
  impressions: "desc",
  clicks: "desc",
  ctr: "desc",
  position: "asc",
} as const;

// ---------------------------------------------------------------
// Formatting
// ---------------------------------------------------------------

export function formatCtr(ctr: number) {
  return <span className="font-medium tabular-nums text-[var(--foreground)]">{ctr}%</span>;
}

// ---------------------------------------------------------------
// URL / page helpers
// ---------------------------------------------------------------

export function getEditableBlogSlug(page: string) {
  const match = getSearchPagePath(page).match(/^\/blog\/([^/]+)\/([^/]+)\/?$/);
  if (!match) return null;

  const [, category, slug] = match;
  return isBlogCategorySlug(category) ? slug : null;
}

function getBlogCategoryFromPage(page: string): BlogCategorySlug | null {
  const blogMatch = getSearchPagePath(page).match(/^\/blog\/([^/]+)(?:\/[^/]+)?\/?$/);
  if (blogMatch && isBlogCategorySlug(blogMatch[1])) {
    return blogMatch[1];
  }

  const treatmentMatch = getSearchPagePath(page).match(/^\/treatments\/([^/]+)\/?$/);
  if (!treatmentMatch) return null;

  const treatmentToCategory: Record<string, string> = {
    implant: "implant",
    orthodontics: "orthodontics",
    prosthetics: "prosthetics",
    restorative: "restorative",
    pediatric: "pediatric",
    prevention: "prevention",
    scaling: "prevention",
  };

  const category = treatmentToCategory[treatmentMatch[1]];
  return category && isBlogCategorySlug(category) ? category : null;
}

// ---------------------------------------------------------------
// Analysis helpers
// ---------------------------------------------------------------

function buildSuggestedTitles(query: string, category?: BlogCategorySlug | null) {
  const currentYear = new Date().getFullYear();
  const categoryLabel = category ? getCategoryLabel(category) : null;
  const categoryPrefix = categoryLabel ? `${categoryLabel} ` : "";

  return [
    `${currentYear}년 ${query} 가이드: 꼭 알아야 할 핵심 정리`,
    `${categoryPrefix}${query} 치료 전 체크해야 할 5가지`,
    `${query}, 어떤 경우에 치과 상담이 필요할까?`,
  ];
}

export function getMetaChecklist(page: string, row: SearchMetricRow) {
  const checklist = [
    "제목 앞에 핵심 키워드 배치",
    "메타 설명에 핵심 정보 1개 이상 포함",
  ];

  if (row.ctr < 1.5) {
    checklist.push("숫자·기간 표현 추가");
  }

  if (getSearchPagePath(page).startsWith("/blog/")) {
    checklist.push("도입부/FAQ가 검색 의도와 맞는지 점검");
  } else if (getSearchPagePath(page).startsWith("/treatments/")) {
    checklist.push("title/description 핵심 항목 보완");
  } else {
    checklist.push("대표 질문 1개를 요약 문구에 반영");
  }

  return checklist.slice(0, 3);
}

export function getQueryActionRecommendation(
  query: string,
  pages: SearchConsoleData["queryTopPages"][string] | undefined,
): QueryActionRecommendation {
  const relatedPages = pages ?? [];

  const editablePage = relatedPages.find((item) => getEditableBlogSlug(item.page));
  if (editablePage) {
    return {
      kind: "edit",
      label: "기존 글 수정 추천",
      description: "이미 이 키워드로 노출 중인 글이 있어 기존 글 보완을 권장합니다.",
      slug: getEditableBlogSlug(editablePage.page) ?? undefined,
    };
  }

  const category = relatedPages
    .map((item) => getBlogCategoryFromPage(item.page))
    .find((value): value is BlogCategorySlug => value !== null);
  if (category) {
    const categoryLabel = getCategoryLabel(category);
    return {
      kind: "new",
      label: "관련 글 작성 추천",
      description: `${categoryLabel} 카테고리 새 글 작성을 검토해 보세요.`,
      category,
      suggestedTitles: buildSuggestedTitles(query, category),
    };
  }

  return {
    kind: "review",
    label: "수동 검토 필요",
    description: "연결 페이지를 확인한 뒤 수정 또는 새 글 여부를 결정하세요.",
    suggestedTitles: buildSuggestedTitles(query, null),
  };
}
