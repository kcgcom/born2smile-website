import { z } from "zod";
import {
  SENTRY_ISSUE_PAGE_SIZE,
  type SentryIssue,
  type SentryIssueLevel,
  type SentryIssuesData,
} from "@/lib/admin-sentry-issues";
import { ADMIN_HEADERS, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

const SUMMARY_LIMIT = 5;
const HEADERS = ADMIN_HEADERS;
const issueDate = z.iso.datetime({ offset: true });
const cursorPattern = /^[\w.:=+/-]{1,200}$/;
const eventCount = z.union([z.int().nonnegative(), z.string().regex(/^\d{1,15}$/).transform(Number)]).nullish();

const issuesSchema = z.array(z.object({
  id: z.string().regex(/^\d+$/),
  shortId: z.string().regex(/^[A-Z0-9_-]+$/i).max(100),
  title: z.string().nullish(),
  level: z.string().nullish(),
  userCount: eventCount,
  lastSeen: issueDate,
  count: eventCount,
  filtered: z.object({ lastSeen: issueDate.nullish(), count: eventCount }).nullish(),
  lifetime: z.object({ count: eventCount }).nullish(),
  permalink: z.string().nullish(),
  transaction: z.string().nullish(),
  culprit: z.string().nullish(),
}));

type SentryApiIssue = z.infer<typeof issuesSchema>[number];

function normalizeLevel(value: string | null | undefined): SentryIssueLevel | null {
  const trimmed = value?.trim();
  switch (trimmed) {
    case "fatal":
    case "error":
    case "warning":
    case "info":
    case "debug":
      return trimmed;
    default:
      return null;
  }
}

function unavailableMessageForStatus(status: number): string {
  switch (status) {
    case 401:
      return "Sentry 인증에 실패했습니다 (401). API 토큰 만료 여부를 확인해 주세요.";
    case 403:
      return "Sentry 이슈 조회 권한이 부족합니다 (403). 토큰의 event:read · project:read 권한을 확인해 주세요.";
    case 404:
      return "Sentry 프로젝트를 찾을 수 없습니다 (404). SENTRY_ORG · SENTRY_PROJECT 설정을 확인해 주세요.";
    case 429:
      return "Sentry API 요청 한도를 초과했습니다 (429). 잠시 후 다시 시도해 주세요.";
    default:
      return "Sentry 이슈를 불러오지 못했습니다.";
  }
}

function issueLabel(transaction: string) {
  if (/^\/?api\/cron\/rebuild(?:\/|$)/.test(transaction)) return "예약 발행 캐시 갱신 오류";
  if (/^\/?api\/admin\/blog-posts(?:\/|$)/.test(transaction)) return "블로그 관리 오류";
  if (/^\/?api\/admin\/site-config\/hours(?:\/|$)/.test(transaction)) return "진료시간 설정 오류";
  if (/^\/?api\/admin\/(?:upload|images)(?:\/|$)/.test(transaction)) return "이미지 관리 오류";
  if (transaction === "/") return "홈페이지 오류";
  if (/^\/?(?:api\/)?admin(?:\/|$)/.test(transaction)) return "관리자 페이지 오류";
  return "사이트 오류";
}

function issueLink(issue: SentryApiIssue, org: string) {
  const permalink = URL.parse(issue.permalink ?? "");
  if (permalink?.protocol === "https:" && !permalink.username && !permalink.password && !permalink.port
    && (permalink.hostname === "sentry.io" || permalink.hostname.endsWith(".sentry.io"))
    && permalink.pathname.endsWith(`/issues/${issue.id}/`)) {
    return `${permalink.origin}${permalink.pathname}`;
  }
  return `https://sentry.io/organizations/${encodeURIComponent(org)}/issues/${issue.id}/`;
}

function issueOccurrences(issue: SentryApiIssue): SentryIssue["occurrences"] {
  if (issue.filtered?.count != null) return { count: issue.filtered.count, lifetime: false };
  const count = issue.lifetime?.count ?? issue.count;
  return count == null ? null : { count, lifetime: true };
}

function pageCursors(header: string | null) {
  let previousCursor = null;
  let nextCursor = null;
  for (const link of header?.split(/,\s*(?=<)/) ?? []) {
    const [, href, params] = link.trim().match(/^<([^>]+)>(.*)$/) ?? [];
    if (!href || !/;\s*results="true"/.test(params)) continue;
    const cursor = /;\s*cursor="([^"]+)"/.exec(params)?.[1] ?? URL.parse(href)?.searchParams.get("cursor");
    if (!cursor || !cursorPattern.test(cursor)) continue;
    if (/;\s*rel="previous"/.test(params)) previousCursor = cursor;
    if (/;\s*rel="next"/.test(params)) nextCursor = cursor;
  }
  return { previousCursor, nextCursor };
}

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request, { requireOwner: true });
  if (!auth.ok) return unauthorizedResponse(auth);

  const params = new URL(request.url).searchParams;
  const history = params.get("view") === "history";
  const cursor = params.get("cursor");
  if (cursor !== null && (!history || !cursorPattern.test(cursor))) {
    return Response.json({ message: "잘못된 오류 기록 페이지입니다." }, { status: 400, headers: HEADERS });
  }
  const org = process.env.SENTRY_ORG?.trim();
  const project = process.env.SENTRY_PROJECT?.trim();
  const token = process.env.SENTRY_READ_TOKEN?.trim() || process.env.SENTRY_AUTH_TOKEN?.trim();
  if (!org || !project || !token) {
    return Response.json({ data: { configured: false } satisfies SentryIssuesData }, { headers: HEADERS });
  }

  try {
    const limit = history ? SENTRY_ISSUE_PAGE_SIZE : SUMMARY_LIMIT;
    const url = new URL(`https://sentry.io/api/0/organizations/${encodeURIComponent(org)}/issues/`);
    url.search = new URLSearchParams({
      project,
      environment: "production",
      query: "is:unresolved issue.category:error",
      sort: "date",
      limit: String(limit),
    }).toString();
    if (cursor) url.searchParams.set("cursor", cursor);
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) {
      console.warn("[sentry-issues] Sentry API returned an error", { status: response.status });
      return unavailableResponse(unavailableMessageForStatus(response.status));
    }

    const parsed = issuesSchema.safeParse(await response.json());
    if (!parsed.success) {
      console.warn("[sentry-issues] Invalid Sentry API response");
      return unavailableResponse();
    }
    const items: SentryIssue[] = parsed.data.slice(0, limit).map(issue => {
      const location = (issue.transaction || issue.culprit || "").replace(/^[A-Z]+ /, "").trim();
      return {
        id: issue.id,
        shortId: issue.shortId,
        label: issueLabel(location),
        title: issue.title?.trim() || null,
        location: location || null,
        level: normalizeLevel(issue.level),
        userCount: issue.userCount ?? null,
        lastSeen: issue.filtered?.lastSeen ?? issue.lastSeen,
        href: issueLink(issue, org),
        occurrences: issueOccurrences(issue),
      };
    });
    const hitsHeader = response.headers.get("x-hits")?.trim() ?? "";
    const parsedHits = /^\d+$/.test(hitsHeader) ? Number.parseInt(hitsHeader, 10) : null;
    const unresolvedCount = parsedHits !== null && parsedHits >= items.length ? parsedHits : items.length;
    const data: SentryIssuesData = {
      configured: true,
      dashboardUrl: `https://sentry.io/organizations/${encodeURIComponent(org)}/issues/`,
      unresolvedCount,
      ...pageCursors(history ? response.headers.get("link") : null),
      items,
    };
    return Response.json({ data }, { headers: HEADERS });
  } catch {
    console.warn("[sentry-issues] Sentry API request failed");
    return unavailableResponse();
  }
}

function unavailableResponse(message = "Sentry 이슈를 불러오지 못했습니다.") {
  return Response.json({ message }, { status: 503, headers: HEADERS });
}
