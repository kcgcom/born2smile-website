import type { BlogBlock } from "@/lib/blog/types";

export function inputClass(hasError: boolean, readOnly = false): string {
  return [
    "w-full rounded-lg border px-3 py-2 text-sm text-[var(--foreground)] focus:outline-none focus:ring-2",
    hasError
      ? "border-red-400 bg-red-50 focus:border-red-400 focus:ring-red-100"
      : "border-[var(--border)] bg-white focus:border-[var(--color-primary)] focus:ring-[var(--color-primary)]/15",
    readOnly ? "bg-[var(--background)] cursor-not-allowed" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function emptyBlock(type: BlogBlock["type"] = "paragraph"): BlogBlock {
  switch (type) {
    case "heading":
      return { type: "heading", level: 2, text: "" };
    case "list":
      return { type: "list", style: "bullet", items: ["", ""] };
    case "faq":
      return { type: "faq", question: "", answer: "" };
    case "image":
      return { type: "image", src: "/images/blog/example.png", alt: "", hidden: false, decorative: false };
    case "relatedLinks":
      return { type: "relatedLinks", items: [{ title: "", href: "", description: "" }] };
    case "table":
      return { type: "table", headers: ["", ""], rows: [["", ""]] };
    case "researchCallout":
      return { type: "researchCallout", title: "", description: "", href: "", linkText: "" };
    case "paragraph":
    default:
      return { type: "paragraph", text: "" };
  }
}

export function makeDefaultBlock(type: BlogBlock["type"]): BlogBlock {
  switch (type) {
    case "heading":
      return { type: "heading", level: 2, text: "새 소제목" };
    case "paragraph":
      return {
        type: "paragraph",
        text: "문단 내용을 입력해 주세요. 구체적인 설명을 덧붙이면 바로 저장됩니다.",
      };
    case "list":
      return { type: "list", style: "bullet", items: ["항목 1", "항목 2"] };
    case "faq":
      return {
        type: "faq",
        question: "자주 묻는 질문을 입력하세요",
        answer: "답변을 입력해 주세요. 환자가 바로 이해할 수 있게 구체적으로 작성합니다.",
      };
    case "image":
      return {
        type: "image",
        src: "/images/blog/example.png",
        alt: "",
        hidden: false,
        decorative: false,
      };
    case "relatedLinks":
      return { type: "relatedLinks", items: [{ title: "관련 링크", href: "/" }] };
    case "table":
      return { type: "table", headers: ["항목", "내용"], rows: [["예시", "내용을 입력하세요"]] };
    case "researchCallout":
      return {
        type: "researchCallout",
        title: "임상 근거가 궁금하신가요?",
        description: "관련 임상 연구를 정리한 페이지입니다.",
        href: "/research/",
        linkText: "연구 자료 보기",
      };
  }
}

export function trimBlockForSave(block: BlogBlock): BlogBlock {
  switch (block.type) {
    case "heading":
      return { ...block, text: block.text.trim() };
    case "paragraph":
      return { ...block, text: block.text.trim() };
    case "list":
      return { ...block, items: block.items.map((item) => item.trim()) };
    case "faq":
      return { ...block, question: block.question.trim(), answer: block.answer.trim() };
    case "image": {
      const caption = block.caption?.trim();
      return {
        type: "image",
        src: block.src.trim(),
        alt: block.decorative ? "" : block.alt.trim(),
        ...(caption ? { caption } : {}),
        ...(block.width && block.height ? { width: block.width, height: block.height } : {}),
        ...(block.hidden ? { hidden: true } : {}),
        ...(block.decorative ? { decorative: true } : {}),
      };
    }
    case "relatedLinks":
      return {
        type: "relatedLinks",
        items: block.items.map((item) => {
          const description = item.description?.trim();
          return {
            title: item.title.trim(),
            href: item.href.trim(),
            ...(description ? { description } : {}),
          };
        }),
      };
    case "table":
      return {
        type: "table",
        headers: block.headers.map((header) => header.trim()),
        rows: block.rows.map((row) => row.map((cell) => cell.trim())),
      };
    case "researchCallout":
      return {
        type: "researchCallout",
        title: block.title.trim(),
        description: block.description.trim(),
        href: block.href.trim(),
        linkText: block.linkText.trim(),
      };
  }
}

export const BLOCK_OPTIONS: { type: BlogBlock["type"]; label: string; desc: string }[] = [
  { type: "heading", label: "제목", desc: "H2/H3" },
  { type: "paragraph", label: "문단", desc: "텍스트" },
  { type: "list", label: "목록", desc: "불릿/번호" },
  { type: "faq", label: "FAQ", desc: "Q&A" },
  { type: "image", label: "이미지", desc: "경로/캡션" },
  { type: "relatedLinks", label: "관련 링크", desc: "링크 모음" },
  { type: "table", label: "표", desc: "비교/정리" },
  { type: "researchCallout", label: "연구 자료", desc: "임상 근거" },
];

export const BLOCK_LABELS: Record<BlogBlock["type"], string> = {
  heading: "제목",
  paragraph: "문단",
  list: "목록",
  faq: "FAQ",
  image: "이미지",
  relatedLinks: "관련 링크",
  table: "표",
  researchCallout: "연구 자료",
};
