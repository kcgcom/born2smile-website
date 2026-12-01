import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod/v4";
import { ADMIN_HEADERS, unauthorizedResponse, verifyAdminRequest } from "../../_lib/auth";
import {
  TaxonomyValidationError,
  discardPendingKeywordTaxonomy,
  getKeywordTaxonomyByVersion,
  getKeywordTaxonomyState,
  getCodeKeywordTaxonomyDiff,
  getPendingKeywordTaxonomyDiff,
  listKeywordTaxonomyVersions,
  isCodeKeywordTaxonomyActive,
  isCodeKeywordTaxonomyPending,
  restoreKeywordTaxonomyVersion,
  stageCodeKeywordTaxonomy,
} from "@/lib/admin-keyword-taxonomy";

const HEADERS = ADMIN_HEADERS;

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("discard-pending") }),
  z.object({ action: z.literal("restore-version"), version: z.number().int().positive() }),
  z.object({ action: z.literal("stage-code") }),
]);

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    // ?view=taxonomy&version=N → 특정 버전의 전체 택소노미 반환
    const viewParam = request.nextUrl.searchParams.get("view");
    const versionParam = request.nextUrl.searchParams.get("version");
    if (viewParam === "taxonomy") {
      const vNum = versionParam ? Number(versionParam) : null;
      const state = await getKeywordTaxonomyState();
      let target;
      if (vNum && state.pending?.version === vNum) target = state.pending;
      else if (vNum && state.active.version === vNum) target = state.active;
      else if (vNum) target = await getKeywordTaxonomyByVersion(vNum);
      else target = state.active;
      return Response.json({
        data: {
          version: target.version,
          taxonomy: target.taxonomy,
          activeTaxonomy: state.active.taxonomy,
        },
      }, { headers: HEADERS });
    }

    const [state, versions, diff, codeDiff, codeMatchesActive, codeMatchesPending, pendingCandidateCount] = await Promise.all([
      getKeywordTaxonomyState(),
      listKeywordTaxonomyVersions(),
      getPendingKeywordTaxonomyDiff(),
      getCodeKeywordTaxonomyDiff(),
      isCodeKeywordTaxonomyActive(),
      isCodeKeywordTaxonomyPending(),
      countPendingCandidates(),
    ]);
    const summarize = (taxonomy: typeof state.active.taxonomy) => ({
      categories: taxonomy.length,
      subgroups: taxonomy.reduce((sum, category) => sum + category.subGroups.length, 0),
      keywords: new Set(taxonomy.flatMap((category) => category.subGroups.flatMap((group) => group.keywords))).size,
    });
    return Response.json({
      data: {
        active: { version: state.active.version, createdAt: state.active.createdAt, ...summarize(state.active.taxonomy) },
        pending: state.pending
          ? { version: state.pending.version, createdAt: state.pending.createdAt, ...summarize(state.pending.taxonomy) }
          : null,
        versions,
        diff,
        codeDiff,
        codeMatchesActive,
        codeMatchesPending,
        pendingCandidateCount,
      },
    }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof TaxonomyValidationError) {
      return Response.json(
        { error: "TAXONOMY_VALIDATION_ERROR", message: error.message },
        { status: 400, headers: HEADERS },
      );
    }
    Sentry.captureException(error);
    return Response.json(
      { error: "TAXONOMY_STATE_ERROR", message: "택소노미 상태를 확인할 수 없습니다." },
      { status: 500, headers: HEADERS },
    );
  }
}

async function countPendingCandidates(): Promise<number> {
  const { getSupabaseAdmin } = await import("@/lib/supabase-admin");
  const { count, error } = await getSupabaseAdmin()
    .from("keyword_taxonomy_candidates")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending");
  if (error) throw error;
  return count ?? 0;
}

export async function POST(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return Response.json(
      { error: "BAD_REQUEST", message: "요청 본문을 파싱할 수 없습니다." },
      { status: 400, headers: HEADERS },
    );
  }

  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return Response.json(
      {
        error: "VALIDATION_ERROR",
        message: parsed.error.issues[0]?.message ?? "요청 입력값이 올바르지 않습니다.",
        issues: parsed.error.issues,
      },
      { status: 400, headers: HEADERS },
    );
  }

  try {
    const input = parsed.data;
    if (input.action === "discard-pending") await discardPendingKeywordTaxonomy();
    else if (input.action === "restore-version") await restoreKeywordTaxonomyVersion(input.version, auth.email);
    else await stageCodeKeywordTaxonomy(auth.email);
    return Response.json({ data: { ok: true } }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof TaxonomyValidationError) {
      return Response.json({ error: "TAXONOMY_STATE_UPDATE_ERROR", message: error.message }, { status: 400, headers: HEADERS });
    }
    Sentry.captureException(error);
    return Response.json(
      { error: "TAXONOMY_STATE_UPDATE_ERROR", message: "택소노미 버전을 변경할 수 없습니다." },
      { status: 500, headers: HEADERS },
    );
  }
}
