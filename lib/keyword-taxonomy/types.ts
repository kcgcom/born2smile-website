import { BLOG_CATEGORY_LABELS } from "@/lib/blog/category-slugs";
import { BLOG_CATEGORY_SLUGS, type BlogCategoryLabel, type BlogCategorySlug } from "@/lib/blog/types";

export const KEYWORD_CATEGORY_SLUGS = [
  ...BLOG_CATEGORY_SLUGS,
  "general-care",
  "dental-choice",
] as const;

export type KeywordCategorySlug = (typeof KEYWORD_CATEGORY_SLUGS)[number];
export type KeywordCategoryLabel = BlogCategoryLabel | "기타 진료" | "치과선택";

export const KEYWORD_CATEGORY_LABELS: Record<KeywordCategorySlug, KeywordCategoryLabel> = {
  ...BLOG_CATEGORY_LABELS,
  "general-care": "기타 진료",
  "dental-choice": "치과선택",
};

/** 분석 주제를 실제 공개 블로그 카테고리로 변환한다. */
export function getBlogCategoryForKeywordTopic(
  category: KeywordCategorySlug,
  subGroup: string,
): BlogCategorySlug {
  if (category === "general-care" && subGroup === "잇몸재생") return "prevention";
  if (category === "general-care" || category === "dental-choice") return "health-tips";
  return category;
}

export function getKeywordCategoryLabel(category: KeywordCategorySlug): KeywordCategoryLabel {
  return KEYWORD_CATEGORY_LABELS[category];
}

export type SearchIntent = "informational" | "commercial" | "transactional" | "navigational";

export interface KeywordSubGroup {
  name: string;             // 서브그룹명 (예: "비용/가격")
  keywords: string[];       // DataLab 분석과 SearchAd 주제 검색량에 함께 사용하는 핵심 키워드 5~8개
  searchIntent: SearchIntent; // 검색 의도 분류
}

export interface TopicAngle {
  template: string;  // 제목 템플릿 (예: "{year}년 {keyword} 총정리: {aspect}")
  subGroup: string;  // 연결된 서브그룹명 (KeywordSubGroup.name과 일치)
  aspect: string;    // 절사 앵글 (예: "건강보험 적용부터 종류별 가격 비교까지")
}

export interface CategoryKeywords {
  category: KeywordCategorySlug; // canonical category slug
  slug: KeywordCategorySlug;     // 영어 URL 슬러그
  subGroups: KeywordSubGroup[];  // 최대 15개 서브그룹 (브릿지 배칭 지원)
  topicAngles: TopicAngle[];     // 블로그 주제 템플릿
}
