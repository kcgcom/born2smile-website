import assert from "node:assert/strict";
import { test } from "node:test";
import { duplicateBlogBlock, duplicateBlogBlockAt, insertBlogBlocks, prepareBlockConversion, replaceBlogBlock } from "../lib/blog/block-editing";
import { normalizeBlogBlocks } from "../lib/blog/normalize-blocks";
import { blogPostSchema, blogPostUpdateSchema } from "../lib/blog-validation";
import { getResearchCalloutNotices, restoreResearchCalloutLabels } from "../lib/blog/research-callout-notices";
import { getCitationTargetIssues, filterPublicCitationTargets, type CitationResearchTarget } from "../lib/blog/citation-targets";
import { getBlogCitations } from "../lib/blog/citations";
import type { BlogBlock } from "../lib/blog/types";
import { emptyBlock } from "../app/admin/(dashboard)/components/blog/block-editors/shared";
import citations from "./fixtures/swallowed-prosthesis-citations.json";
import { getSupabaseAdmin } from "../lib/supabase-admin";
import { validateBlogCitationTargets, filterPublicBlogCitations } from "../lib/blog/citation-targets-server";
import { getResearchPageFresh, getAllResearchSlugsFresh } from "../lib/research/papers";

function paragraph(): Extract<BlogBlock, { type: "paragraph" }> {
  return { type: "paragraph", text: citations[0].quote, citations: [structuredClone(citations[0])] };
}

const publicTargets = new Map<string, CitationResearchTarget>([["swallowed-dental-prosthesis", {
  verified: true, paperIds: ["birk-2016-esge-foreign-bodies", "lee-2025-foreign-body-imaging"],
}]]);

function useOfflineDatabaseEnvironment() {
  const previousUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const previousKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.NEXT_PUBLIC_SUPABASE_URL ||= "http://127.0.0.1:1";
  process.env.SUPABASE_SERVICE_ROLE_KEY ||= "test-only-not-a-real-key";
  return () => {
    if (previousUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
    else process.env.NEXT_PUBLIC_SUPABASE_URL = previousUrl;
    if (previousKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = previousKey;
  };
}

test("내부 해설 없이 외부 원문만 있는 근거도 저장하고 표시한다", () => {
  const { researchHref, ...externalCitation } = citations[0];
  assert.ok(researchHref);
  for (const citation of [externalCitation, { ...externalCitation, researchHref: "" }]) {
    const blocks = normalizeBlogBlocks([{ type: "paragraph", text: citation.quote, citations: [citation] }]);
    const saved = blogPostUpdateSchema.parse({ blocks });
    const [actual] = getBlogCitations(saved.blocks!);
    for (const [key, value] of Object.entries(externalCitation)) {
      assert.deepEqual(actual[key as keyof typeof externalCitation], value);
    }
  }
});

test("관리자 저장 정규화는 주석을 보존하고 잘못된 연결을 거부한다", () => {
  const blocks = citations.map((citation, index) => index === 2
    ? { type: "faq", question: "병원에서는 어떤 검사를 하나요?", answer: citation.quote, citations: [citation] }
    : { type: "paragraph", text: citation.quote, citations: [citation] });
  const normalized = normalizeBlogBlocks(blocks);
  assert.deepEqual(blogPostUpdateSchema.parse({ blocks: normalized }).blocks, blocks);
  assert.deepEqual(getBlogCitations(normalized).map((citation) => citation.id), citations.map((citation) => citation.id));
  const changed = [{ ...blocks[0], text: "수정된 본문에서는 원래 인용 문장이 사라졌습니다." }];
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: normalizeBlogBlocks(changed) }).success, false);
  for (const patch of [
    { sourceHref: "javascript:alert(1)" },
    { researchHref: "//example.com/research/test#paper-test" },
    { researchHref: "/research/../admin#paper-test" },
  ]) {
    const bad = [{ ...blocks[0], citations: [{ ...citations[0], ...patch }] }];
    assert.equal(blogPostUpdateSchema.safeParse({ blocks: normalizeBlogBlocks(bad) }).success, false);
  }
  const duplicated = [...normalized, normalized[0]];
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: duplicated }).success, true);
  assert.equal(getBlogCitations(duplicated).length, 3);
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: normalizeBlogBlocks([{ ...blocks[0], citations: "bad" }]) }).success, false);
});

test("복제본의 근거를 수정해도 원본과 충돌하지 않고 저장된다", () => {
  const original = paragraph();
  const copy = duplicateBlogBlock(original) as typeof original;
  assert.notEqual(copy.citations![0].id, original.citations![0].id);
  copy.citations![0].title = "복제본에서 수정한 근거";
  const saved = blogPostUpdateSchema.parse({ blocks: normalizeBlogBlocks([original, copy]) });
  assert.deepEqual(saved.blocks, [original, copy]);
  assert.equal(original.citations![0].title, citations[0].title);
  assert.equal(getBlogCitations(saved.blocks!).length, 2);
});

test("60개 초과 추가·복제·API 정규화에서 내용을 자르지 않는다", () => {
  const blocks: BlogBlock[] = Array.from({ length: 60 }, (_, index) => ({ type: "paragraph", text: `문단 ${index + 1}: 초과한 내용을 삭제하지 않고 보존하는 검증입니다.` }));
  const before = structuredClone(blocks);
  assert.throws(() => duplicateBlogBlockAt(blocks, 0), /최대 60개/);
  assert.throws(() => insertBlogBlocks(blocks, blocks.length, [paragraph()]), /최대 60개/);
  assert.deepEqual(blocks, before);
  const normalized = normalizeBlogBlocks([...blocks, paragraph()]);
  assert.equal(normalized.length, 61);
  assert.deepEqual(normalized[60], paragraph());
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: normalized }).success, false);
  assert.equal(blogPostSchema.safeParse({ slug: "overflow-check", title: "블록 수 제한 검사", subtitle: "기존 내용을 보존하는 검사", excerpt: "본문이 제한을 넘었을 때 데이터를 삭제하지 않는지 확인합니다.", category: "prosthetics", tags: [], date: "2026-09-30", published: false, blocks: normalized }).success, false);
  const expanded = normalizeBlogBlocks([{ type: "faq", items: Array.from({ length: 61 }, () => ({ question: "검사에 관한 질문입니다", answer: "본문을 여러 개로 펼친 뒤에도 모든 내용을 보존해야 합니다." })) }]);
  assert.equal(expanded.length, 61);
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: expanded }).success, false);
  assert.equal(duplicateBlogBlockAt(blocks.slice(0, 59), 0).length, 60);
});

test("관리자 표시 정보는 반복 조회해도 원문 필드를 바꾸지 않는다", async () => {
  const blocks: BlogBlock[] = [{ type: "researchCallout", title: "연구 자료 제목", description: "임상 연구를 정리한 설명입니다.", href: "/research/private", linkText: "연구 자료 보기" }];
  const before = structuredClone(blocks);
  for (let index = 0; index < 2; index++) {
    const notices = await getResearchCalloutNotices(blocks, async () => ({ verified: false }));
    assert.match(notices["/research/private"], /비공개/);
    assert.deepEqual(blogPostUpdateSchema.parse({ blocks: normalizeBlogBlocks(blocks) }).blocks, before);
  }
  assert.match((await getResearchCalloutNotices(blocks, async () => undefined))["/research/private"], /찾을 수 없습니다/);
  assert.deepEqual(blocks, before);
});

test("기존 오염 복구는 자동 안내의 세 필드가 함께 있을 때만 적용한다", () => {
  const original: BlogBlock = { type: "researchCallout", title: "원래 제목", description: "원래 연구 자료 설명입니다.", href: "/research/private", linkText: "연구 보기" };
  const polluted = { ...original, title: original.title + " (비공개) (비공개)", linkText: original.linkText + " · 비공개 · 비공개", description: original.description + " 현재 검증 전 상태라 관리자에게만 보입니다.".repeat(2) };
  assert.deepEqual(restoreResearchCalloutLabels([polluted]), [original]);
  assert.deepEqual(restoreResearchCalloutLabels([original]), [original]);
  const authored = { ...original, title: "직접 작성한 제목 (비공개)" };
  assert.deepEqual(restoreResearchCalloutLabels([authored]), [authored]);
});

test("문단과 FAQ 변환은 작성 중인 내용과 주석을 보존한다", () => {
  const original = paragraph();
  original.text += " 이 문장은 저장 전 작성 중인 설명입니다.";
  const converted = prepareBlockConversion(original, "faq", emptyBlock);
  assert.equal(converted.warning, null);
  const faq = converted.blocks[0];
  assert.equal(faq.type, "faq");
  if (faq.type !== "faq") throw new Error("FAQ expected");
  assert.equal(faq.answer, original.text);
  assert.deepEqual(faq.citations, original.citations);
  faq.question = "목에 이물감이 남을 수도 있나요?";
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: converted.blocks }).success, true);
  const back = prepareBlockConversion(faq, "paragraph", emptyBlock);
  assert.equal(back.warning, null);
  assert.deepEqual(back.blocks, [
    { type: "heading", level: 3, text: faq.question },
    { type: "paragraph", text: original.text, citations: original.citations },
  ]);
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: back.blocks }).success, true);
});

test("FAQ 질문의 중복 문구와 최대 길이가 답변 주석을 깨뜨리지 않는다", () => {
  const faq: BlogBlock = {
    type: "faq", question: "X-ray" + "가".repeat(145), answer: "X-ray" + "나".repeat(2995),
    citations: [{ ...citations[2], quote: "X-ray" }],
  };
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: [faq] }).success, true);
  const result = prepareBlockConversion(faq, "paragraph", emptyBlock);
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: result.blocks }).success, true);
  assert.deepEqual(result.blocks[0], { type: "heading", level: 3, text: faq.question });
  assert.deepEqual(result.blocks[1], { type: "paragraph", text: faq.answer, citations: faq.citations });
  const full = Array.from({ length: 60 }, () => paragraph());
  const before = structuredClone(full);
  assert.throws(() => replaceBlogBlock(full, 0, result.blocks), /60개를 넘습니다/);
  assert.deepEqual(full, before);
  assert.deepEqual(replaceBlogBlock([faq, paragraph()], 0, result.blocks), [...result.blocks, paragraph()]);
});

test("보존할 수 없는 타입 변경은 삭제할 주석 수를 명시한다", () => {
  const original = paragraph();
  const before = structuredClone(original);
  const changed = prepareBlockConversion(original, "heading", emptyBlock);
  assert.match(changed.warning ?? "", /주석 1개/);
  assert.match(changed.warning ?? "", /삭제/);
  assert.deepEqual(original, before);
  assert.equal(prepareBlockConversion(original, "paragraph", emptyBlock).warning, null);
});

test("연결 문장 오류는 블록·주석 이름과 수정 방법을 알려준다", () => {
  const changed = paragraph();
  changed.text = "원래 문장을 지우고 새롭게 작성한 본문입니다.";
  const result = blogPostUpdateSchema.safeParse({ blocks: [changed] });
  assert.equal(result.success, false);
  if (result.success) throw new Error("Expected validation error");
  assert.deepEqual(result.error.issues[0].path, ["blocks", 0, "citations", 0, "quote"]);
  assert.ok(result.error.issues[0].message.includes(citations[0].title));
  assert.match(result.error.issues[0].message, /다시 연결/);
  changed.citations![0].quote = changed.text;
  assert.equal(blogPostUpdateSchema.safeParse({ blocks: [changed] }).success, true);
});

test("없는 페이지·논문은 거부하고 비공개 자료는 초안에만 허용한다", () => {
  assert.deepEqual(getCitationTargetIssues([paragraph()], publicTargets, true), []);
  assert.match(getCitationTargetIssues([paragraph()], new Map(), false)[0].message, /연구 페이지가 없습니다/);
  const missingPaper = new Map([["swallowed-dental-prosthesis", { verified: true, paperIds: [] }]]);
  assert.match(getCitationTargetIssues([paragraph()], missingPaper, true)[0].message, /해당 논문이 없습니다/);
  const privateTargets = new Map([["swallowed-dental-prosthesis", { ...publicTargets.get("swallowed-dental-prosthesis")!, verified: false }]]);
  assert.deepEqual(getCitationTargetIssues([paragraph()], privateTargets, false), []);
  assert.match(getCitationTargetIssues([paragraph()], privateTargets, true)[0].message, /비공개/);
});

test("공개 화면에서 잘못된 근거를 숨겨도 원본과 기존 본문은 손상되지 않는다", () => {
  const original: BlogBlock[] = [paragraph(), { type: "relatedLinks", items: [
    { title: "연구 자료", href: "/research/swallowed-dental-prosthesis" },
    { title: "다른 글", href: "/blog/prosthetics/crown-fell-off-what-to-do" },
  ] }];
  const before = structuredClone(original);
  const rendered = filterPublicCitationTargets(original, new Map());
  assert.deepEqual(original, before);
  assert.deepEqual(rendered[0], { ...original[0], citations: [] });
  assert.deepEqual(rendered[1], { type: "relatedLinks", items: [{ title: "다른 글", href: "/blog/prosthetics/crown-fell-off-what-to-do" }] });
  assert.deepEqual(filterPublicCitationTargets(original, publicTargets), original);
});

test("조회 장애 시 저장은 중단하고 본문을 남긴 채 주석을 숨긴다", async () => {
  const restoreEnvironment = useOfflineDatabaseEnvironment();
  const db = getSupabaseAdmin();
  const originalFrom = db.from;
  try {
    db.from = (() => ({ select: () => ({ in: async () => ({ data: null, error: { message: "offline" } }) }) })) as unknown as typeof db.from;
    await assert.rejects(() => validateBlogCitationTargets([paragraph()], true), /상태를 확인하지 못했습니다/);
    assert.deepEqual(await filterPublicBlogCitations([paragraph()]), [{ ...paragraph(), citations: [] }]);
    db.from = (() => ({ select: () => ({ in: async () => ({
      data: [{ slug: "swallowed-dental-prosthesis", verified: false, data: null }], error: null,
    }) }) })) as unknown as typeof db.from;
    assert.deepEqual(await filterPublicBlogCitations([paragraph()]), [{ ...paragraph(), citations: [] }]);
  } finally { db.from = originalFrom; restoreEnvironment(); }
});

test("비공개 또는 삭제가 확인되면 연구 페이지를 과거 스냅샷으로 되살리지 않는다", async () => {
  const restoreEnvironment = useOfflineDatabaseEnvironment();
  const db = getSupabaseAdmin();
  const originalFrom = db.from;
  try {
    for (const data of [null, { verified: false, data: { slug: "swallowed-dental-prosthesis" } }]) {
      const query = { select: () => query, eq: () => query, maybeSingle: async () => ({ data, error: null }), order: async () => ({ data: [], error: null }) };
      db.from = (() => query) as unknown as typeof db.from;
      assert.equal(await getResearchPageFresh("swallowed-dental-prosthesis"), undefined);
      assert.deepEqual(await getAllResearchSlugsFresh(), []);
    }
    const offline = {
      select: () => offline, eq: () => offline,
      in: async () => ({ data: null, error: { message: "offline" } }),
      maybeSingle: async () => ({ data: null, error: { message: "offline" } }),
      order: async () => ({ data: null, error: { message: "offline" } }),
    };
    db.from = (() => offline) as unknown as typeof db.from;
    await assert.rejects(() => getResearchPageFresh("swallowed-dental-prosthesis"), /공개 상태를 확인하지 못했습니다/);
    await assert.rejects(() => getAllResearchSlugsFresh(), /목록을 확인하지 못했습니다/);
    assert.deepEqual(await filterPublicBlogCitations([paragraph()]), [{ ...paragraph(), citations: [] }]);
  } finally { db.from = originalFrom; restoreEnvironment(); }
});
