import { z } from "zod/v4";

export const plannerItemTypes = ["blog", "page", "faq"] as const;
export const plannerStatuses = [
  "approved",
  "in_progress",
  "review",
  "scheduled",
  "published",
  "deferred",
  "dismissed",
] as const;
export const plannerPriorities = ["now", "next", "watch"] as const;

export type PlannerItemType = (typeof plannerItemTypes)[number];
export type PlannerStatus = (typeof plannerStatuses)[number];
export type PlannerPriority = (typeof plannerPriorities)[number];

export interface ContentPlannerItem {
  id: string;
  opportunityKey: string;
  itemType: PlannerItemType;
  title: string;
  category: string;
  targetPage: string;
  status: PlannerStatus;
  priority: PlannerPriority;
  rationale: string;
  brief: Record<string, unknown>;
  sourceSnapshot: Record<string, unknown>;
  dueDate: string | null;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export const createPlannerItemSchema = z.object({
  title: z.string().trim().min(2, "제목은 2자 이상 입력하세요.").max(160, "제목은 160자 이하로 입력하세요."),
  itemType: z.enum(plannerItemTypes),
  targetPage: z.string().trim().max(240).optional().default(""),
  rationale: z.string().trim().max(2000).optional().default(""),
  dueDate: z.iso.date().nullable().optional(),
  status: z.enum(["approved", "deferred"]).optional().default("approved"),
}).strict();

export const updatePlannerItemSchema = z.object({
  baseUpdatedAt: z.iso.datetime({ offset: true }).optional(),
  status: z.enum(plannerStatuses).optional(),
  priority: z.enum(plannerPriorities).optional(),
  dueDate: z.iso.date().nullable().optional(),
  title: z.string().trim().min(2, "제목은 2자 이상 입력하세요.").max(160, "제목은 160자 이하로 입력하세요.").optional(),
  itemType: z.enum(plannerItemTypes).optional(),
  targetPage: z.string().trim().max(240).optional(),
  rationale: z.string().trim().max(2000).optional(),
}).strict().refine(
  (value) =>
    value.status !== undefined
    || value.priority !== undefined
    || value.dueDate !== undefined
    || value.title !== undefined
    || value.itemType !== undefined
    || value.targetPage !== undefined
    || value.rationale !== undefined,
  "수정할 값이 없습니다",
);

interface PlannerRow {
  id: string;
  opportunity_key: string;
  item_type: PlannerItemType;
  title: string;
  category: string;
  target_page: string;
  status: PlannerStatus;
  priority: PlannerPriority;
  rationale: string;
  brief: Record<string, unknown> | null;
  source_snapshot: Record<string, unknown> | null;
  due_date: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export function mapPlannerRow(row: PlannerRow): ContentPlannerItem {
  const snapshot = { ...(row.source_snapshot ?? {}) };
  if (snapshot.taskWorkflow && typeof snapshot.taskWorkflow === "object" && !Array.isArray(snapshot.taskWorkflow)) {
    const workflow = { ...snapshot.taskWorkflow as Record<string, unknown> };
    delete workflow.claimHash;
    delete workflow.proposalHash;
    delete workflow.requestHash;
    snapshot.taskWorkflow = workflow;
  }
  return {
    id: row.id,
    opportunityKey: row.opportunity_key,
    itemType: row.item_type,
    title: row.title,
    category: row.category,
    targetPage: row.target_page,
    status: row.status,
    priority: row.priority,
    rationale: row.rationale,
    brief: row.brief ?? {},
    sourceSnapshot: snapshot,
    dueDate: row.due_date,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
