export const SENTRY_ISSUE_HISTORY_PATH = "/admin/system/overview";
export const SENTRY_ISSUE_PAGE_SIZE = 25;

export interface SentryIssue {
  id: string;
  shortId: string;
  label: string;
  lastSeen: string;
  href: string;
  occurrences: { count: number; lifetime: boolean } | null;
}

export type SentryIssuesData =
  | { configured: false }
  | { configured: true; items: SentryIssue[]; previousCursor: string | null; nextCursor: string | null };
