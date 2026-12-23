import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { isSupabaseTimeoutError } from "@/lib/supabase-errors";
import { createPlannerItemSchema, mapPlannerRow } from "@/lib/content-planner";

const HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization" } as const;

export async function GET(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);

  try {
    const { data, error } = await getSupabaseAdmin()
      .from("content_planner_items")
      .select("*")
      .order("updated_at", { ascending: false });
    if (error) throw error;
    const items = (data ?? []).map(mapPlannerRow);
    return Response.json({ data: items }, { headers: HEADERS });
  } catch (error) {
    Sentry.captureException(error);
    const isTimeout = isSupabaseTimeoutError(error);
    return Response.json(
      {
        error: isTimeout ? "GATEWAY_TIMEOUT" : "API_ERROR",
        message: isTimeout
          ? "작업함 목록 조회가 시간 초과되었습니다. 잠시 후 다시 시도해 주세요."
          : "작업함 목록을 불러올 수 없습니다",
      },
      { status: isTimeout ? 504 : 500, headers: HEADERS },
    );
  }
}

export async function POST(request: NextRequest) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  if (auth.email === "cli@admin" || auth.email.startsWith("agent:")) {
    return Response.json(
      { error: "FORBIDDEN", message: "작업 추가에는 관리자 로그인이 필요합니다." },
      { status: 403, headers: HEADERS },
    );
  }

  const parsed = createPlannerItemSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION_ERROR", message: parsed.error.issues[0]?.message ?? "작업 입력이 올바르지 않습니다.", issues: parsed.error.issues },
      { status: 400, headers: HEADERS },
    );
  }

  try {
    const now = new Date().toISOString();
    const { data, error } = await getSupabaseAdmin()
      .from("content_planner_items")
      .insert({
        opportunity_key: `manual:${randomUUID()}`,
        item_type: parsed.data.itemType,
        title: parsed.data.title,
        category: parsed.data.itemType === "blog" ? "general" : parsed.data.itemType,
        target_page: parsed.data.targetPage,
        status: parsed.data.status,
        priority: "now",
        rationale: parsed.data.rationale,
        brief: {},
        source_snapshot: { taskWorkflow: { version: 1, proposalPending: false } },
        due_date: parsed.data.dueDate ?? null,
        created_by: auth.email,
        created_at: now,
        updated_at: now,
      })
      .select("*")
      .single();
    if (error) throw error;
    return Response.json({ data: mapPlannerRow(data) }, { status: 201, headers: HEADERS });
  } catch (error) {
    Sentry.captureException(error);
    const isTimeout = isSupabaseTimeoutError(error);
    return Response.json(
      {
        error: isTimeout ? "GATEWAY_TIMEOUT" : "API_ERROR",
        message: isTimeout
          ? "작업 추가가 시간 초과되었습니다. 잠시 후 다시 시도해 주세요."
          : "새 작업을 추가할 수 없습니다.",
      },
      { status: isTimeout ? 504 : 500, headers: HEADERS },
    );
  }
}
