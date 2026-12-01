// =============================================================
// 블로그 타입 정의
// =============================================================

export const BLOG_SLUG_REGEX = /^[a-z0-9][a-z0-9-]{0,200}[a-z0-9]$/;

export interface BlogRelatedLinkItem {
  title: string;
  href: string;
  description?: string;
}

export interface BlogCitation {
  id: string;
  /** Exact, unique text in the paragraph or FAQ answer that this source supports. */
  quote: string;
  title: string;
  summary: string;
  sourceLabel: string;
  researchHref?: string;
  sourceHref: string;
}

export type BlogBlock =
  | {
      type: "heading";
      level: 2 | 3;
      text: string;
    }
  | {
      type: "paragraph";
      text: string;
      citations?: BlogCitation[];
    }
  | {
      type: "list";
      style: "bullet" | "number";
      items: string[];
    }
  | {
      type: "faq";
      question: string;
      answer: string;
      citations?: BlogCitation[];
    }
  | {
      type: "image";
      src: string;
      alt: string;
      caption?: string;
      width?: number;
      height?: number;
      hidden?: boolean;
      decorative?: boolean;
    }
  | {
      type: "relatedLinks";
      items: BlogRelatedLinkItem[];
    }
  | {
      type: "table";
      headers: string[];
      rows: string[][];
    }
  | {
      type: "researchCallout";
      title: string;
      description: string;
      href: string;
      linkText: string;
    };

/** 목록 페이지용 메타데이터 (본문 미포함) */
export interface BlogPostMeta {
  slug: string;
  category: BlogCategoryValue;
  tags: string[];
  title: string;
  subtitle: string;
  excerpt: string;
  date: string;
  dateModified?: string;
  readTime: string;
}

/** 상세 페이지용 전체 데이터 (본문 포함) */
export interface BlogPost extends Omit<BlogPostMeta, "readTime"> {
  /** block-based rich content */
  blocks: BlogBlock[];
  /** 수동 입력 시 사용. 생략하면 빌드 시 blocks 글자 수 기반 자동 계산 (한국어 분당 ~500자) */
  readTime?: string;
}

export const BLOG_TAGS = [
  "환자 안내",
  "치료후관리",
  "증상가이드",
  "비교가이드",
  "임산부",
  "시니어",
] as const;

export const BLOG_CATEGORY_SLUGS = [
  "prevention",
  "restorative",
  "prosthetics",
  "implant",
  "orthodontics",
  "pediatric",
  "health-tips",
] as const;

export type BlogCategorySlug = (typeof BLOG_CATEGORY_SLUGS)[number];

export const BLOG_CATEGORY_LABELS_LIST = [
  "예방관리",
  "보존치료",
  "보철치료",
  "임플란트",
  "치아교정",
  "소아치료",
  "건강상식",
] as const;

export type BlogCategoryLabel = (typeof BLOG_CATEGORY_LABELS_LIST)[number];

export const BLOG_CATEGORIES = [
  "전체",
  ...BLOG_CATEGORY_LABELS_LIST,
] as const;

export type BlogCategory = (typeof BLOG_CATEGORIES)[number];

/** UI 필터용 category 값 */
export type BlogCategoryFilter = "all" | BlogCategorySlug;

/** canonical blog category 값 */
export type BlogCategoryValue = BlogCategorySlug;

export type BlogTag = (typeof BLOG_TAGS)[number];
