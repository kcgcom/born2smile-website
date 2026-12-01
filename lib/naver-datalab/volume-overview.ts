import { isRelevantRelatedKeyword } from "@/lib/keyword-taxonomy/filters";
import type { CategoryKeywords, KeywordCategorySlug } from "@/lib/keyword-taxonomy/types";
import type { VolumeDataEntry } from "@/lib/trend-analysis";
import { getActiveSearchAdSnapshotRecord } from "@/lib/admin-searchad-snapshots";
import type { SearchAdKeywordData } from "@/lib/admin-naver-searchad";
import { normalizeCompactText } from "@/lib/text";

function normalizeCompact(text: string): string {
  return normalizeCompactText(text);
}

export async function fetchVolumeOverviewData(
  keywordTaxonomy: CategoryKeywords[],
  taxonomyVersion: number | null,
): Promise<{ data: Record<string, VolumeDataEntry>; coverage: number } | { error: string } | undefined> {
  try {
    const allKeywords: Array<{ category: KeywordCategorySlug; subGroup: string; keywords: string[] }> = [];
    for (const ck of keywordTaxonomy) {
      for (const sg of ck.subGroups) {
        allKeywords.push({
          category: ck.category,
          subGroup: sg.name,
          keywords: sg.keywords,
        });
      }
    }

    const activeSnapshot = await getActiveSearchAdSnapshotRecord();
    const volumeResults: SearchAdKeywordData[] | null = activeSnapshot?.data ?? null;

    if (!volumeResults || volumeResults.length === 0 || (taxonomyVersion != null && activeSnapshot?.taxonomyVersion !== taxonomyVersion)) {
      return { error: "EMPTY_RESULTS" };
    }

    const keywordMap = new Map(
      volumeResults
        .filter((value) => !value.isRelated)
        .map((value) => [normalizeCompact(value.keyword), value]),
    );
    const relatedItems = volumeResults.filter((value) => value.isRelated);

    const data: Record<string, VolumeDataEntry> = {};
    let matched = 0;

    for (const group of allKeywords) {
      const key = `${group.category}:${group.subGroup}`;
      let totalQcCnt = 0;
      let anyEstimated = false;
      let hasData = false;
      const directKws: Array<{ keyword: string; volume: number }> = [];

      for (const keyword of group.keywords) {
        const keywordData = keywordMap.get(normalizeCompact(keyword));
        if (!keywordData) continue;
        totalQcCnt += keywordData.monthlyTotalQcCnt;
        if (keywordData.isEstimated) anyEstimated = true;
        hasData = true;
        directKws.push({ keyword, volume: keywordData.monthlyTotalQcCnt });
      }

      const normalizedVolumeKws = group.keywords.map(normalizeCompact);
      const groupRelatedMap = new Map<string, { keyword: string; volume: number }>();

      for (const related of relatedItems) {
        if (!isRelevantRelatedKeyword(related.keyword)) continue;
        const normalized = normalizeCompact(related.keyword);
        if (!groupRelatedMap.has(normalized) && normalizedVolumeKws.some((volumeKeyword) => normalized.includes(volumeKeyword))) {
          groupRelatedMap.set(normalized, {
            keyword: related.keyword,
            volume: related.monthlyTotalQcCnt,
          });
        }
      }

      const topRelated = Array.from(groupRelatedMap.values())
        .sort((a, b) => b.volume - a.volume);

      if (hasData) {
        matched++;
        data[key] = {
          monthlyTotalQcCnt: totalQcCnt,
          isEstimated: anyEstimated,
          relatedKeywords: topRelated,
          directKeywords: directKws,
        };
        continue;
      }

      if (topRelated.length > 0) {
        matched++;
        data[key] = {
          monthlyTotalQcCnt: 0,
          isEstimated: false,
          relatedKeywords: topRelated,
          directKeywords: [],
        };
      }
    }

    const coverage = allKeywords.length > 0 ? matched / allKeywords.length : 0;
    return { data, coverage };
  } catch (error) {
    return { error: error instanceof Error ? error.message : "UNKNOWN_ERROR" };
  }
}

/** 서브그룹별 검색량 맵 추출 */
export function buildSubGroupVolumes(
  category: string,
  subGroupNames: string[],
  volumeData: Record<string, VolumeDataEntry> | undefined,
): { monthlyTotalVolume: number | null; subGroupVolumes: Record<string, number> | null } {
  if (!volumeData) return { monthlyTotalVolume: null, subGroupVolumes: null };
  let total = 0;
  let hasAny = false;
  const sgMap: Record<string, number> = {};
  for (const name of subGroupNames) {
    const vol = volumeData[`${category}:${name}`];
    if (!vol) continue;
    total += vol.monthlyTotalQcCnt;
    sgMap[name] = vol.monthlyTotalQcCnt;
    hasAny = true;
  }
  return hasAny
    ? { monthlyTotalVolume: total, subGroupVolumes: sgMap }
    : { monthlyTotalVolume: null, subGroupVolumes: null };
}
