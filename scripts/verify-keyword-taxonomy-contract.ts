import assert from "node:assert/strict";
import {
  CATEGORY_KEYWORDS,
  KEYWORD_CATEGORY_SLUGS,
  getBlogCategoryForKeywordTopic,
  validateCategoryKeywords,
} from "../lib/admin-naver-datalab-keywords";
import { isBlogCategorySlug } from "../lib/blog";
import { validateKeywordTaxonomy } from "../lib/admin-keyword-taxonomy";
import { getTaxonomyDiffCount, getTaxonomyDiffLines, getTaxonomyRefreshPlan } from "../lib/admin-taxonomy-refresh";

validateCategoryKeywords();
const taxonomy = validateKeywordTaxonomy(CATEGORY_KEYWORDS);
const categorySlugs = taxonomy.map((category) => category.slug);
assert.deepEqual(
  [...categorySlugs].sort(),
  [...KEYWORD_CATEGORY_SLUGS].sort(),
  "카테고리 상수와 코드 택소노미가 일치해야 합니다.",
);

const normalizedKeywords = new Map<string, string>();
for (const category of taxonomy) {
  for (const subgroup of category.subGroups) {
    const contentCategory = getBlogCategoryForKeywordTopic(category.slug, subgroup.name);
    assert.equal(isBlogCategorySlug(contentCategory), true, `${category.slug}/${subgroup.name}의 공개 발행 카테고리가 유효하지 않습니다.`);
    assert.equal(
      category.topicAngles.some((angle) => angle.subGroup === subgroup.name),
      true,
      `${category.slug}/${subgroup.name}의 주제 템플릿이 없습니다.`,
    );
    for (const keyword of subgroup.keywords) {
      const normalized = keyword.replace(/\s+/g, "").toLowerCase();
      const previous = normalizedKeywords.get(normalized);
      assert.equal(previous, undefined, `${keyword}가 ${previous}와 중복됩니다.`);
      normalizedKeywords.set(normalized, `${category.slug}/${subgroup.name}`);
    }
  }
}

assert.equal(getBlogCategoryForKeywordTopic("general-care", "발치/사랑니"), "health-tips");
assert.equal(getBlogCategoryForKeywordTopic("general-care", "잇몸재생"), "prevention");
assert.equal(categorySlugs.includes("general-care"), true);
assert.equal(categorySlugs.includes("health-tips"), true);
assert.equal(taxonomy.find((category) => category.slug === "general-care")?.subGroups.some((group) => group.name === "잇몸재생"), true);
assert.equal(taxonomy.find((category) => category.slug === "prevention")?.subGroups.some((group) => group.name.includes("잇몸재생")), false);

assert.equal(getTaxonomyRefreshPlan({ pendingVersion: null, codeMatchesActive: true, codeMatchesPending: false }), "refresh");
assert.equal(getTaxonomyRefreshPlan({ pendingVersion: null, codeMatchesActive: false, codeMatchesPending: false }), "stage-and-refresh");
assert.equal(getTaxonomyRefreshPlan({ pendingVersion: 5, codeMatchesActive: false, codeMatchesPending: true }), "refresh-pending");
assert.equal(getTaxonomyRefreshPlan({ pendingVersion: 5, codeMatchesActive: false, codeMatchesPending: false }), "conflict");
assert.equal(getTaxonomyRefreshPlan({ pendingVersion: 5, codeMatchesActive: true, codeMatchesPending: false }), "conflict");

const diff = {
  addedKeywords: [{ category: "prevention" as const, subgroup: "구강관리제품", keyword: "워터픽" }],
  removedKeywords: [{ category: "prevention" as const, subgroup: "구강위생", keyword: "워터픽" }],
  addedSubgroups: [{ category: "prevention" as const, subgroup: "구강관리제품" }],
  removedSubgroups: [],
};
assert.deepEqual(getTaxonomyDiffCount(diff), { added: 2, removed: 1 });
assert.deepEqual(getTaxonomyDiffLines(diff, () => "예방관리"), [
  "+ 새 서브그룹: 예방관리 / 구강관리제품",
  "+ 키워드: 예방관리 / 구강관리제품 / 워터픽",
  "- 키워드: 예방관리 / 구강위생 / 워터픽",
]);

console.log(JSON.stringify({
  ok: true,
  categories: taxonomy.length,
  subgroups: taxonomy.reduce((sum, category) => sum + category.subGroups.length, 0),
  keywords: normalizedKeywords.size,
  analysisOnlyMappings: taxonomy.flatMap((category) => category.subGroups
    .map((subgroup) => ({ slug: category.slug, subGroup: subgroup.name, contentCategory: getBlogCategoryForKeywordTopic(category.slug, subgroup.name) }))
    .filter((item) => item.slug !== item.contentCategory)),
}, null, 2));
