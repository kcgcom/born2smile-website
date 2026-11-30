import { NextRequest } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { verifyAdminRequest, unauthorizedResponse } from "../_lib/auth";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { mapPlannerRow } from "@/lib/content-planner";
import { contentCoverageActionKey, loadContentReevaluationStates, withContentReevaluationState } from "@/lib/content-coverage/reevaluation-store";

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
    const states = await loadContentReevaluationStates(items.flatMap((item) => {
      const actionKey = contentCoverageActionKey(item);
      return actionKey ? [actionKey] : [];
    }));
    return Response.json({ data: items.map((item) => {
      const actionKey = contentCoverageActionKey(item);
      return withContentReevaluationState(item, actionKey ? states.get(actionKey) ?? null : null);
    }) }, { headers: HEADERS });
  } catch (error) {
    Sentry.captureException(error);
    return Response.json(
      { error: "API_ERROR", message: "작업함 목록을 불러올 수 없습니다" },
      { status: 500, headers: HEADERS },
    );
  }
}
