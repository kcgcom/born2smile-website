export const SENTRY_ISSUE_HISTORY_PATH = "/admin/system/overview";
export const SENTRY_ISSUE_PAGE_SIZE = 25;
export const SENTRY_ISSUE_PREVIEW_LIMIT = 5;

export type SentryIssueLevel = "fatal" | "error" | "warning" | "info" | "debug" | "unknown";

export interface SentryIssue {
  id: string;
  shortId: string;
  label: string;
  title?: string | null;
  location?: string | null;
  level?: SentryIssueLevel | null;
  userCount?: number | null;
  lastSeen: string;
  href: string;
  occurrences: { count: number; lifetime: boolean } | null;
}

export type SentryIssuesData =
  | { configured: false }
  | {
      configured: true;
      dashboardUrl?: string;
      unresolvedCount?: number;
      items: SentryIssue[];
      previousCursor: string | null;
      nextCursor: string | null;
    };
