import { z } from "zod";
import { forbidden, unauthorizedResponse, verifyAdminRequest } from "../_lib/auth";

const ISSUE_LIMIT = 5;
const HEADERS = { "Cache-Control": "private, no-store", Vary: "Authorization" };
const issueDate = z.iso.datetime({ offset: true });

const issuesSchema = z.array(z.object({
  id: z.string().regex(/^\d+$/),
  shortId: z.string().regex(/^[A-Z0-9_-]+$/i).max(100),
  lastSeen: issueDate,
  filtered: z.object({ lastSeen: issueDate.nullish() }).nullish(),
  permalink: z.string().nullish(),
  transaction: z.string().nullish(),
  culprit: z.string().nullish(),
}));

export type SentryIssuesData =
  | { configured: false }
  | { configured: true; items: { id: string; shortId: string; label: string; lastSeen: string; href: string }[] };

function issueLabel(transaction: string) {
  if (/^\/?api\/cron\/rebuild(?:\/|$)/.test(transaction)) return "예약 발행 캐시 갱신 오류";
  if (/^\/?api\/admin\/blog-posts(?:\/|$)/.test(transaction)) return "블로그 관리 오류";
  if (/^\/?api\/admin\/site-config\/hours(?:\/|$)/.test(transaction)) return "진료시간 설정 오류";
  if (/^\/?api\/admin\/(?:upload|images)(?:\/|$)/.test(transaction)) return "이미지 관리 오류";
  if (transaction === "/") return "홈페이지 오류";
  if (/^\/?(?:api\/)?admin(?:\/|$)/.test(transaction)) return "관리자 페이지 오류";
  return "사이트 오류";
}

function issueLink(issue: z.infer<typeof issuesSchema>[number], org: string) {
  const permalink = URL.parse(issue.permalink ?? "");
  if (permalink?.protocol === "https:" && !permalink.username && !permalink.password && !permalink.port
    && (permalink.hostname === "sentry.io" || permalink.hostname.endsWith(".sentry.io"))
    && permalink.pathname.endsWith(`/issues/${issue.id}/`)) {
    return `${permalink.origin}${permalink.pathname}`;
  }
  return `https://sentry.io/organizations/${encodeURIComponent(org)}/issues/${issue.id}/`;
}

export async function GET(request: Request) {
  const auth = await verifyAdminRequest(request);
  if (!auth.ok) return unauthorizedResponse(auth);
  if (!auth.access?.isOwner) return unauthorizedResponse(forbidden());

  const org = process.env.SENTRY_ORG?.trim();
  const project = process.env.SENTRY_PROJECT?.trim();
  const token = process.env.SENTRY_AUTH_TOKEN?.trim();
  if (!org || !project || !token) {
    return Response.json({ data: { configured: false } satisfies SentryIssuesData }, { headers: HEADERS });
  }

  try {
    const url = new URL(`https://sentry.io/api/0/organizations/${encodeURIComponent(org)}/issues/`);
    url.search = new URLSearchParams({
      project,
      environment: "production",
      query: "is:unresolved issue.category:error",
      sort: "date",
      limit: String(ISSUE_LIMIT),
    }).toString();
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) throw new Error("Sentry issue query failed");

    const issues = issuesSchema.parse(await response.json());
    const data: SentryIssuesData = {
      configured: true,
      items: issues.slice(0, ISSUE_LIMIT).map(issue => ({
        id: issue.id,
        shortId: issue.shortId,
        label: issueLabel((issue.transaction || issue.culprit || "").replace(/^[A-Z]+ /, "")),
        lastSeen: issue.filtered?.lastSeen ?? issue.lastSeen,
        href: issueLink(issue, org),
      })),
    };
    return Response.json({ data }, { headers: HEADERS });
  } catch {
    return Response.json({ message: "Sentry 이슈를 불러오지 못했습니다." }, { status: 503, headers: HEADERS });
  }
}
