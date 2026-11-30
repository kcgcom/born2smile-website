import type { BlogBlock } from "./types";

/**
 * 블록 배열의 전체 텍스트 길이를 기준으로 예상 읽기 시간("N분")을 계산합니다.
 */
export function calculateBlogReadTime(blocks: BlogBlock[]): string {
  const totalChars = blocks.reduce((sum, block) => {
    switch (block.type) {
      case "heading":
      case "paragraph":
        return sum + block.text.length;
      case "image":
        return block.hidden ? sum : sum + (block.caption?.length ?? 0);
      case "list":
        return sum + block.items.reduce((acc, item) => acc + item.length, 0);
      case "faq":
        return sum + block.question.length + block.answer.length;
      case "relatedLinks":
        return sum + block.items.reduce(
          (acc, item) => acc + item.title.length + item.href.length + (item.description?.length ?? 0),
          0,
        );
      case "table":
        return sum + block.headers.reduce((acc, item) => acc + item.length, 0)
          + block.rows.reduce(
            (rowAcc, row) => rowAcc + row.reduce((cellAcc, cell) => cellAcc + cell.length, 0),
            0,
          );
      case "researchCallout":
        return sum + block.title.length + block.description.length + block.href.length + block.linkText.length;
      default:
        return sum;
    }
  }, 0);
  return `${Math.max(1, Math.ceil(totalChars / 500))}분`;
}
