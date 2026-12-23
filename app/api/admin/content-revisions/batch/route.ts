import { z } from "zod/v4";
import { after } from "next/server";
import { verifyAdminRequest, unauthorizedResponse } from "../../_lib/auth";
import { tryRevalidateBlogCaches } from "../../_lib/blog-cache";
import {
  classifyRevisionRisk,
  revisionContentSchema,
  revisionReadTime,
  type RevisionRiskTier,
} from "@/lib/content-revisions";
import {
  getRevisionSource,
  REVISION_HEADERS,
  revisionUnavailable,
} from "@/lib/content-revisions-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { validateBlogCitationTargets } from "@/lib/blog/citation-targets-server";
import { getBlogPostCacheTag } from "@/lib/blog-supabase";
import { safeRevalidateTag } from "@/lib/cache-tags";
import { normalizeBlogCategory } from "@/lib/blog/category-slugs";
import { submitBlogPostToIndexNow } from "@/lib/indexnow";
import { getTodayKST } from "@/lib/date";

const batchRequestSchema = z.object({
  action: z.enum(["apply", "discard", "auto"]),
  ids: z.array(z.uuid()).min(1).max(100).optional(),
  dryRun: z.boolean().optional(),
}).strict();

type BatchItemOutcome =
  | "applied"
  | "would_apply"
  | "discarded"
  | "would_discard"
  | "skipped"
  | "failed";

interface BatchItemResult {
  id: string;
  slug: string;
  outcome: BatchItemOutcome;
  tier?: RevisionRiskTier;
  reason?: string;
}

export async function POST(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  const parsed = batchRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION_ERROR", message: "일괄 처리 요청 형식이 올바르지 않습니다.", issues: parsed.error.issues },
      { status: 400, headers: REVISION_HEADERS },
    );
  }

  const { action, ids, dryRun = false } = parsed.data;
  const isHumanAdmin = !auth.email.startsWith("agent:") && auth.email !== "cli@admin";
  if (!isHumanAdmin && action !== "auto") {
    return Response.json(
      { error: "FORBIDDEN", message: "에이전트·CLI 키로는 auto 모드만 실행할 수 있습니다. 직접 일괄 반영·폐기에는 관리자 로그인이 필요합니다." },
      { status: 403, headers: REVISION_HEADERS },
    );
  }
  if ((action === "apply" || action === "discard") && (!ids || ids.length === 0)) {
    return Response.json(
      { error: "INVALID_REQUEST", message: "처리할 수정안 ID 목록이 필요합니다." },
      { status: 400, headers: REVISION_HEADERS },
    );
  }

  try {
    const db = getSupabaseAdmin();
    const baseQuery = db
      .from("blog_content_revisions")
      .select("id,slug,base_revision,original,candidate,status,created_at");
    const { data: revisions, error: listError } = ids
      ? await baseQuery.in("id", ids)
      : await baseQuery.eq("status", "draft").order("created_at", { ascending: true }).limit(100);
    if (listError) throw listError;

    const sourceCache = new Map<string, Awaited<ReturnType<typeof getRevisionSource>>>();
    const results: BatchItemResult[] = [];
    let applied = 0;
    let discarded = 0;
    let skipped = 0;
    let failed = 0;
    const todayKst = getTodayKST();

    for (const proposal of revisions ?? []) {
      if (proposal.status !== "draft") {
        skipped += 1;
        results.push({ id: proposal.id, slug: proposal.slug, outcome: "skipped", reason: `already_${proposal.status}` });
        continue;
      }

      if (!sourceCache.has(proposal.slug)) {
        sourceCache.set(proposal.slug, await getRevisionSource(proposal.slug));
      }
      const source = sourceCache.get(proposal.slug);
      if (!source) {
        if (action === "discard") {
          if (!dryRun) {
            const { data: disc, error: discErr } = await db.rpc("discard_blog_content_revision", {
              p_id: proposal.id,
              p_actor: auth.email,
            });
            if (discErr || disc?.status !== "discarded") {
              failed += 1;
              results.push({ id: proposal.id, slug: proposal.slug, outcome: "failed", reason: disc?.status ?? "discard_error" });
              continue;
            }
          }
          discarded += 1;
          results.push({ id: proposal.id, slug: proposal.slug, outcome: dryRun ? "would_discard" : "discarded" });
        } else {
          skipped += 1;
          results.push({ id: proposal.id, slug: proposal.slug, outcome: "skipped", reason: "source_not_found" });
        }
        continue;
      }

      const conflict = source.revision !== proposal.base_revision;
      const origParsed = revisionContentSchema.safeParse(proposal.original);
      const candParsed = revisionContentSchema.safeParse(proposal.candidate);
      const risk = origParsed.success && candParsed.success
        ? classifyRevisionRisk(origParsed.data, candParsed.data, { published: source.published, conflict })
        : {
            tier: (conflict ? "conflict" : "review_required") as RevisionRiskTier,
            label: conflict ? "충돌" : "검토 필요",
            autoApplicable: false,
            autoDiscardable: conflict,
            summary: conflict ? "원본 글이 이미 수정되어 폐기 대상입니다." : "원본 스키마 확인이 필요합니다.",
          };

      const targetOp: "apply" | "discard" | "skip" =
        action === "discard"
          ? "discard"
          : action === "apply"
            ? (conflict ? "skip" : "apply")
            : risk.autoDiscardable
              ? "discard"
              : risk.autoApplicable
                ? "apply"
                : "skip";

      if (targetOp === "skip") {
        skipped += 1;
        results.push({
          id: proposal.id,
          slug: proposal.slug,
          outcome: "skipped",
          tier: risk.tier,
          reason: conflict ? "conflict" : "review_required",
        });
        continue;
      }

      if (targetOp === "discard") {
        if (!dryRun) {
          const { data: disc, error: discErr } = await db.rpc("discard_blog_content_revision", {
            p_id: proposal.id,
            p_actor: auth.email,
          });
          if (discErr || disc?.status !== "discarded") {
            failed += 1;
            results.push({ id: proposal.id, slug: proposal.slug, outcome: "failed", tier: risk.tier, reason: disc?.status ?? "discard_error" });
            continue;
          }
        }
        discarded += 1;
        results.push({ id: proposal.id, slug: proposal.slug, outcome: dryRun ? "would_discard" : "discarded", tier: risk.tier });
        continue;
      }

      if (!candParsed.success) {
        failed += 1;
        results.push({ id: proposal.id, slug: proposal.slug, outcome: "failed", tier: risk.tier, reason: "invalid_candidate" });
        continue;
      }

      const issues = await validateBlogCitationTargets(candParsed.data.blocks, source.published);
      if (issues.length > 0) {
        skipped += 1;
        results.push({ id: proposal.id, slug: proposal.slug, outcome: "skipped", tier: risk.tier, reason: "citation_validation_error" });
        continue;
      }

      if (dryRun) {
        applied += 1;
        results.push({ id: proposal.id, slug: proposal.slug, outcome: "would_apply", tier: risk.tier });
        continue;
      }

      const { data: appliedRow, error: applyErr } = await db.rpc("apply_blog_content_revision", {
        p_id: proposal.id,
        p_actor: auth.email,
        p_read_time: revisionReadTime(candParsed.data),
      });
      if (applyErr || appliedRow?.status !== "applied") {
        failed += 1;
        results.push({ id: proposal.id, slug: proposal.slug, outcome: "failed", tier: risk.tier, reason: appliedRow?.status ?? "apply_error" });
        continue;
      }

      // Refresh cached source revision so subsequent revisions in the same batch see the conflict.
      sourceCache.set(proposal.slug, {
        ...source,
        revision: typeof appliedRow.revision === "string" ? appliedRow.revision : `${source.revision}-updated`,
      });

      const isPublic = appliedRow.published && appliedRow.date <= todayKst;
      if (isPublic) {
        tryRevalidateBlogCaches({
          slug: appliedRow.slug,
          category: normalizeBlogCategory(appliedRow.category) ?? undefined,
          previousCategory: normalizeBlogCategory(appliedRow.previousCategory) ?? undefined,
        }, "revision-batch-apply");
        after(() => submitBlogPostToIndexNow(appliedRow.slug, appliedRow.category, "revision_apply"));
      } else {
        safeRevalidateTag(getBlogPostCacheTag(appliedRow.slug), "revision-batch-apply");
      }

      applied += 1;
      results.push({ id: proposal.id, slug: proposal.slug, outcome: "applied", tier: risk.tier });
    }

    return Response.json(
      {
        data: {
          dryRun,
          summary: { total: results.length, applied, discarded, skipped, failed },
          results,
        },
      },
      { status: 200, headers: REVISION_HEADERS },
    );
  } catch {
    return revisionUnavailable();
  }
}
