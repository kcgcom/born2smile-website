import { z } from "zod";
import {
  buildChecklyMonitorHref,
  extractChecklyResultError,
  type ChecklyCheckSummary,
  type ChecklyFailureSummary,
  type ChecklyStatusData,
} from "@/lib/admin-checkly";
import { ADMIN_HEADERS, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

const HEADERS = ADMIN_HEADERS;
const CHECKLY_API_BASE = "https://api.checklyhq.com/v1";
const MAX_FAILURE_DETAIL_FETCHES = 5;

const checkSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  checkType: z.string().default("API"),
  activated: z.boolean().default(true),
  frequency: z.number().nonnegative().default(0),
  locations: z.array(z.string()).default([]),
}).passthrough();

const checkStatusSchema = z.object({
  checkId: z.string().min(1),
  name: z.string().optional(),
  hasFailures: z.boolean().default(false),
  hasErrors: z.boolean().default(false),
  isDegraded: z.boolean().default(false),
  longestRun: z.number().nullable().optional(),
  shortestRun: z.number().nullable().optional(),
  updated_at: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
}).passthrough();

const checkResultSchema = z.object({
  runLocation: z.string().default(""),
  hasFailures: z.boolean().default(false),
  hasErrors: z.boolean().default(false),
  responseTime: z.number().nullable().optional(),
  startedAt: z.string().nullable().optional(),
  created_at: z.string().nullable().optional(),
}).passthrough();

async function fetchChecklyJson(path: string, apiKey: string, accountId: string): Promise<Response> {
  return fetch(`${CHECKLY_API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "X-Checkly-Account": accountId,
      Accept: "application/json",
    },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(5000),
  });
}

async function fetchLatestFailure(
  checkId: string,
  apiKey: string,
  accountId: string,
): Promise<ChecklyFailureSummary | null> {
  try {
    const response = await fetchChecklyJson(
      `/check-results/${encodeURIComponent(checkId)}?limit=5&resultType=FINAL`,
      apiKey,
      accountId,
    );
    if (!response.ok) return null;
    const parsed = z.array(checkResultSchema).safeParse(await response.json());
    if (!parsed.success) return null;
    const failed = parsed.data.find((item) => item.hasFailures || item.hasErrors);
    if (!failed) return null;
    return {
      runLocation: failed.runLocation || "unknown",
      startedAt: failed.startedAt ?? failed.created_at ?? new Date().toISOString(),
      responseTime: failed.responseTime ?? null,
      errorMessage: extractChecklyResultError(failed),
    };
  } catch {
    return null;
  }
}

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  const apiKey = process.env.CHECKLY_API_KEY?.trim();
  const accountId = process.env.CHECKLY_ACCOUNT_ID?.trim();
  if (!apiKey || !accountId) {
    return Response.json({ data: { configured: false } satisfies ChecklyStatusData }, { headers: HEADERS });
  }

  try {
    const [checksRes, statusesRes] = await Promise.all([
      fetchChecklyJson("/checks", apiKey, accountId),
      fetchChecklyJson("/check-statuses", apiKey, accountId),
    ]);

    if (!checksRes.ok || !statusesRes.ok) {
      console.warn("[checkly-status] Checkly API returned an error", {
        checksStatus: checksRes.status,
        statusesStatus: statusesRes.status,
      });
      return unavailableResponse();
    }

    const parsedChecks = z.array(checkSchema).safeParse(await checksRes.json());
    const parsedStatuses = z.array(checkStatusSchema).safeParse(await statusesRes.json());
    if (!parsedChecks.success || !parsedStatuses.success) {
      console.warn("[checkly-status] Invalid Checkly API response");
      return unavailableResponse();
    }

    const statusByCheckId = new Map(parsedStatuses.data.map((status) => [status.checkId, status]));
    const failingIds = parsedChecks.data
      .filter((check) => {
        const status = statusByCheckId.get(check.id);
        return Boolean(status && (status.hasFailures || status.hasErrors));
      })
      .slice(0, MAX_FAILURE_DETAIL_FETCHES)
      .map((check) => check.id);

    const failureDetails = new Map<string, ChecklyFailureSummary | null>();
    if (failingIds.length > 0) {
      const results = await Promise.all(
        failingIds.map(async (id) => [id, await fetchLatestFailure(id, apiKey, accountId)] as const),
      );
      for (const [id, detail] of results) {
        failureDetails.set(id, detail);
      }
    }

    const checks: ChecklyCheckSummary[] = parsedChecks.data
      .map((check) => {
        const status = statusByCheckId.get(check.id);
        return {
          id: check.id,
          name: check.name,
          checkType: check.checkType,
          activated: check.activated,
          frequency: check.frequency,
          locations: check.locations,
          hasFailures: status?.hasFailures ?? false,
          hasErrors: status?.hasErrors ?? false,
          isDegraded: status?.isDegraded ?? false,
          longestRun: status?.longestRun ?? null,
          shortestRun: status?.shortestRun ?? null,
          lastCheckedAt: status?.updated_at ?? status?.created_at ?? null,
          href: buildChecklyMonitorHref(accountId, check.id),
          latestFailure: failureDetails.get(check.id) ?? null,
        };
      })
      .sort((a, b) => {
        const aFail = a.hasFailures || a.hasErrors ? 1 : 0;
        const bFail = b.hasFailures || b.hasErrors ? 1 : 0;
        if (aFail !== bFail) return bFail - aFail;
        return a.name.localeCompare(b.name);
      });

    const data: ChecklyStatusData = {
      configured: true,
      checks,
      fetchedAt: new Date().toISOString(),
    };
    return Response.json({ data }, { headers: HEADERS });
  } catch {
    console.warn("[checkly-status] Checkly API request failed");
    return unavailableResponse();
  }
}

function unavailableResponse() {
  return Response.json({ message: "Checkly 상태를 불러오지 못했습니다." }, { status: 503, headers: HEADERS });
}
