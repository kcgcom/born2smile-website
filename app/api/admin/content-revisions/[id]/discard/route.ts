import { z } from "zod/v4";
import { verifyAdminRequest, unauthorizedResponse } from "../../../_lib/auth";
import { getContentRevision, REVISION_HEADERS, revisionResult, revisionUnavailable } from "@/lib/content-revisions-server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  if (auth.email === "cli@admin" || auth.email.startsWith("agent:")) {
    return Response.json({ error: "FORBIDDEN", message: "수정안 폐기에는 관리자 로그인이 필요합니다." }, { status: 403, headers: REVISION_HEADERS });
  }
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "INVALID_ID", message: "수정안 ID가 올바르지 않습니다." }, { status: 400, headers: REVISION_HEADERS });
  }
  try {
    const proposal = await getContentRevision(id);
    if (!proposal) return revisionResult({ status: "not_found" });
    if (proposal.status === "applied") return revisionResult({ status: "already_applied" });
    if (proposal.status !== "draft") return revisionResult({ status: "already_closed" });
    const { data, error } = await getSupabaseAdmin().rpc("discard_blog_content_revision", { p_id: id, p_actor: auth.email });
    if (error) throw error;
    return revisionResult(data);
  } catch {
    return revisionUnavailable();
  }
}
