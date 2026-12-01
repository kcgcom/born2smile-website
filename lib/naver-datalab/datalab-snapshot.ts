import type { NaverDatalabData } from "@/lib/admin-naver-datalab";
import type { CategoryKeywords, KeywordCategorySlug } from "@/lib/keyword-taxonomy/types";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isMissingTableError } from "@/lib/supabase-errors";

export type TrendDetailScope = "both" | "short" | "long";
export type DatalabSettledResults = PromiseSettledResult<{ ck: CategoryKeywords; raw: NaverDatalabData }>[];

type DatalabSnapshotCategory = { slug: KeywordCategorySlug; raw: NaverDatalabData };
type DatalabSnapshotRow = {
  taxonomy_version: number;
  short_term_data?: DatalabSnapshotCategory[];
  long_term_data?: DatalabSnapshotCategory[];
};

const DATALAB_SNAPSHOT_COLUMNS = {
  short: "taxonomy_version,short_term_data",
  long: "taxonomy_version,long_term_data",
  both: "taxonomy_version,short_term_data,long_term_data",
} as const;

export async function getActiveDatalabSnapshot(
  taxonomyVersion: number,
  taxonomy: CategoryKeywords[],
  detail: TrendDetailScope,
): Promise<{
  shortTerm: DatalabSettledResults | null;
  longTerm: DatalabSettledResults | null;
} | null> {
  const admin = getSupabaseAdmin();
  const { data: pointer, error: pointerError } = await admin
    .from("datalab_snapshot_pointer")
    .select("snapshot_id")
    .eq("singleton", true)
    .maybeSingle();
  if (pointerError) {
    if (isMissingTableError(pointerError)) return null;
    throw pointerError;
  }
  if (!pointer?.snapshot_id) return null;

  const { data, error } = await admin
    .from("datalab_snapshots")
    .select(DATALAB_SNAPSHOT_COLUMNS[detail])
    .eq("id", pointer.snapshot_id)
    .single()
    .overrideTypes<DatalabSnapshotRow, { merge: false }>();
  if (error) throw error;
  if (data.taxonomy_version !== taxonomyVersion) return null;

  const toSettled = (rows: DatalabSnapshotCategory[]): DatalabSettledResults =>
    taxonomy.map((ck) => {
      const row = rows.find((item) => item.slug === ck.slug);
      return row
        ? { status: "fulfilled" as const, value: { ck, raw: row.raw } }
        : { status: "rejected" as const, reason: new Error(`${ck.slug} DataLab 스냅샷 누락`) };
    });

  return {
    shortTerm: data.short_term_data ? toSettled(data.short_term_data) : null,
    longTerm: data.long_term_data ? toSettled(data.long_term_data) : null,
  };
}
