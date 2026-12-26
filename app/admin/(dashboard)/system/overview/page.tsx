import { Suspense } from "react";
import { fetchSentryIssuesData } from "@/lib/admin-sentry-server";
import { fetchSyntheticsStatusData } from "@/lib/admin-synthetics-server";
import { requireAdminServer } from "@/lib/server-admin-check";
import { AdminLoadingSkeleton } from "../../components/AdminLoadingSkeleton";
import { MonitoringOverview, type DevServiceLink } from "../../components/MonitoringOverview";
import { SentryIssueHistory } from "../../components/SentryIssueHistory";
import { SyntheticsStatusSection } from "../../components/SyntheticsStatusSection";

export const dynamic = "force-dynamic";

async function SentryIssuesStream({ cursor }: { cursor?: string }) {
  const result = await fetchSentryIssuesData({ history: true, cursor: cursor ?? null });
  return <SentryIssueHistory cursor={cursor} initialData={result.ok ? result.data : undefined} embedded />;
}

async function SyntheticsStatusStream({ dashboardUrl }: { dashboardUrl: string }) {
  const result = await fetchSyntheticsStatusData();
  return <SyntheticsStatusSection dashboardUrl={dashboardUrl} initialData={result.ok ? result.data : undefined} embedded />;
}

function buildServiceLinks(grafanaDashboardUrl: string): ReadonlyArray<DevServiceLink> {
  const sentryOrg = process.env.SENTRY_ORG?.trim() || "born2smile";
  const sentryProject = process.env.SENTRY_PROJECT?.trim();
  const sentryUrl = sentryProject
    ? `https://${encodeURIComponent(sentryOrg)}.sentry.io/issues/?project=${encodeURIComponent(sentryProject)}`
    : `https://${encodeURIComponent(sentryOrg)}.sentry.io/issues/`;

  const searchConsoleSiteUrl = process.env.SEARCH_CONSOLE_SITE_URL?.trim();
  const searchConsoleHref = searchConsoleSiteUrl
    ? `https://search.google.com/search-console?resource_id=${encodeURIComponent(searchConsoleSiteUrl)}`
    : "https://search.google.com/search-console";

  const ga4PropertyId = process.env.GA4_PROPERTY_ID?.trim();
  const ga4Href = ga4PropertyId && /^\d+$/.test(ga4PropertyId)
    ? `https://analytics.google.com/analytics/web/#/p${ga4PropertyId}/reports/intelligenthome`
    : "https://analytics.google.com/";

  return [
    { label: "GitHub 저장소", description: "코드 · PR · 커밋", href: "https://github.com/kcgcom/born2smile-website" },
    { label: "Vercel", description: "배포 · Cron · 로그", href: "https://vercel.com/born2smile/born2smile-website" },
    { label: "Supabase", description: "DB · Storage · 웹훅", href: "https://supabase.com/dashboard" },
    { label: "Sentry", description: "오류 추적 · 이슈", href: sentryUrl },
    { label: "Grafana Cloud", description: "사이트 접속 · 화면 점검", href: grafanaDashboardUrl },
    { label: "Google Analytics", description: "GA4 방문 · 트래픽", href: ga4Href },
    { label: "PostHog", description: "행동 분석 · 리플레이", href: "https://us.posthog.com/" },
    { label: "Google Cloud", description: "OIDC · API 자격 증명", href: "https://console.cloud.google.com/" },
    { label: "Search Console", description: "구글 검색 · 색인", href: searchConsoleHref },
    { label: "네이버 서치어드바이저", description: "네이버 색인 · 사이트맵", href: "https://searchadvisor.naver.com/" },
  ];
}

export default async function AdminSystemOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ cursor?: string | string[] }>;
}) {
  await requireAdminServer();
  const resolvedParams = await searchParams;
  const cursor = typeof resolvedParams.cursor === "string" ? resolvedParams.cursor : undefined;

  const grafanaBaseUrl = (process.env.GRAFANA_URL?.trim() || "https://born2smile.grafana.net").replace(/\/+$/, "");
  const syntheticsDashboardUrl = `${grafanaBaseUrl}/a/grafana-synthetic-monitoring-app/checks`;
  const serviceLinks = buildServiceLinks(syntheticsDashboardUrl);

  return (
    <MonitoringOverview
      cursor={cursor}
      syntheticsDashboardUrl={syntheticsDashboardUrl}
      serviceLinks={serviceLinks}
      sentrySlot={(
        <Suspense fallback={<AdminLoadingSkeleton variant="table" />}>
          <SentryIssuesStream cursor={cursor} />
        </Suspense>
      )}
      syntheticsSlot={(
        <Suspense fallback={<AdminLoadingSkeleton variant="table" />}>
          <SyntheticsStatusStream dashboardUrl={syntheticsDashboardUrl} />
        </Suspense>
      )}
    />
  );
}
