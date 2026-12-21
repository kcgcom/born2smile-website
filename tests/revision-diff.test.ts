import assert from "node:assert/strict";
import { test } from "node:test";
import type { RevisionContent } from "../lib/content-revisions";
import { diffBlocks, diffTokens, getMetadataDiffs, groupUnchangedBlocks } from "../lib/revision-diff";

const baseContent: RevisionContent = {
  title: "아이가 치과 치료 받고 왔다면",
  subtitle: "보호자가 꼭 알아야 할 치료 후 주의사항",
  excerpt: "기존 요약",
  category: "pediatric",
  tags: ["환자 안내"],
  blocks: [
    { type: "heading", level: 2, text: "마취 후 입술과 볼 깨물기에 주의해 주세요" },
    { type: "paragraph", text: "마취가 풀리는 2~3시간 동안 지켜봐 주세요." },
    { type: "paragraph", text: "정기 검진이 가장 좋은 예방입니다." },
  ],
};

test("diffTokens는 공백 단위로 변경된 토큰만 구분한다", () => {
  const tokens = diffTokens("마취 후 입술과 볼 깨물기", "마취 후 입술·볼·혀 깨물기");
  assert.deepEqual(tokens, [
    { kind: "equal", text: "마취 후 " },
    { kind: "removed", text: "입술과 볼" },
    { kind: "added", text: "입술·볼·혀" },
    { kind: "equal", text: " 깨물기" },
  ]);
});

test("diffBlocks와 groupUnchangedBlocks는 수정·추가·무변경 블록을 구분한다", () => {
  const candidateBlocks: RevisionContent["blocks"] = [
    { type: "heading", level: 2, text: "마취 후 입술·볼·혀 깨물기에 주의해 주세요" },
    { type: "paragraph", text: "마취가 풀리는 2~3시간 동안 지켜봐 주세요." },
    { type: "list", style: "bullet", items: ["침과 피는 삼키게 해 주세요."] },
    { type: "paragraph", text: "정기 검진이 가장 좋은 예방입니다." },
  ];
  const diff = diffBlocks(baseContent.blocks, candidateBlocks);
  assert.equal(diff[0]?.kind, "modified");
  assert.equal(diff[1]?.kind, "unchanged");
  assert.equal(diff[2]?.kind, "added");
  assert.equal(diff[3]?.kind, "unchanged");

  const grouped = groupUnchangedBlocks(diff);
  assert.equal(grouped.length, 4);
  assert.equal(grouped[1]?.kind, "unchangedRun");
});

test("getMetadataDiffs는 변경된 메타데이터 필드만 반환한다", () => {
  const diffs = getMetadataDiffs(baseContent, { ...baseContent, excerpt: "새 요약", tags: ["환자 안내", "소아"] });
  assert.deepEqual(diffs.map(item => item.key), ["excerpt", "tags"]);
});
