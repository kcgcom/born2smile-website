import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod/v4";
import { verifyAdminRequest, unauthorizedResponse } from "../../_lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { mapPlannerRow, updatePlannerItemSchema } from "@/lib/content-planner";
import { taskWorkflow } from "@/lib/content-tasks";
import { loadTask, saveTask, TaskError, taskConflict, taskFailure } from "@/lib/content-tasks-server";

const HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization" } as const;

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  if (auth.email === "cli@admin" || auth.email.startsWith("agent:")) return taskFailure(new TaskError(403, "HUMAN_APPROVAL_REQUIRED", "작업 승인·보류·완료에는 관리자 로그인이 필요합니다."));

  const parsed = updatePlannerItemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION_ERROR", message: "수정할 작업 정보가 올바르지 않습니다", issues: parsed.error.issues },
      { status: 400, headers: HEADERS },
    );
  }

  const { id } = await params;
  const updates = {
    ...(parsed.data.status !== undefined ? { status: parsed.data.status } : {}),
    ...(parsed.data.priority !== undefined ? { priority: parsed.data.priority } : {}),
    ...(parsed.data.dueDate !== undefined ? { due_date: parsed.data.dueDate } : {}),
    ...(parsed.data.title !== undefined ? { title: parsed.data.title } : {}),
    ...(parsed.data.itemType !== undefined ? { item_type: parsed.data.itemType } : {}),
    ...(parsed.data.targetPage !== undefined ? { target_page: parsed.data.targetPage } : {}),
    ...(parsed.data.rationale !== undefined ? { rationale: parsed.data.rationale } : {}),
    updated_at: new Date().toISOString(),
  };

  try {
    const previous = await loadTask(id);
    const workflow = taskWorkflow(previous.source_snapshot);
    if ((parsed.data.baseUpdatedAt && parsed.data.baseUpdatedAt !== previous.updated_at) || (previous.source_snapshot.taskWorkflow && !parsed.data.baseUpdatedAt)) throw taskConflict();
    const sourceSnapshot = parsed.data.status ? { ...previous.source_snapshot, taskWorkflow: { ...workflow, proposalPending: false, claimHash: undefined, leaseExpiresAt: null, requestId: undefined, requestHash: undefined } } : previous.source_snapshot;
    const data = await saveTask(previous, { ...updates, source_snapshot: sourceSnapshot });
    const item = mapPlannerRow(data);
    return Response.json({ data: item }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof TaskError) return taskFailure(error);
    Sentry.captureException(error);
    return Response.json(
      { error: "API_ERROR", message: "작업을 수정할 수 없습니다" },
      { status: 500, headers: HEADERS },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  if (!auth.access?.isOwner || auth.email === "cli@admin" || auth.email.startsWith("agent:")) {
    return taskFailure(new TaskError(403, "OWNER_REQUIRED", "작업 삭제에는 원장 관리자 로그인이 필요합니다."));
  }

  const { id } = await params;
  if (!z.uuid().safeParse(id).success) {
    return Response.json({ error: "VALIDATION_ERROR", message: "올바른 작업 ID가 아닙니다." }, { status: 400, headers: HEADERS });
  }

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("content_planner_items")
      .delete()
      .eq("id", id)
      .select("id")
      .maybeSingle();
    if (error) throw error;
    if (!data) return taskFailure(new TaskError(404, "TASK_NOT_FOUND", "작업을 찾을 수 없습니다."));
    return Response.json({ data: { id: data.id, deleted: true } }, { headers: HEADERS });
  } catch (error) {
    if (error instanceof TaskError) return taskFailure(error);
    Sentry.captureException(error);
    return Response.json(
      { error: "API_ERROR", message: "작업을 삭제할 수 없습니다." },
      { status: 500, headers: HEADERS },
    );
  }
}
