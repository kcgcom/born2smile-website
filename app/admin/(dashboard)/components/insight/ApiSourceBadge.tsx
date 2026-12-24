"use client";

import { ExternalLink } from "lucide-react";

interface ApiSource {
  name: string;
  url: string;
}

const API_SOURCES: Record<string, ApiSource> = {
  ga4: {
    name: "Google Analytics 4",
    url: "https://analytics.google.com/",
  },
  searchConsole: {
    name: "Google Search Console",
    url: "https://search.google.com/search-console",
  },
  naverDatalab: {
    name: "Naver DataLab",
    url: "https://datalab.naver.com/",
  },
  naverSearchAd: {
    name: "Naver 검색광고",
    url: "https://searchad.naver.com/",
  },
  pagespeedInsights: {
    name: "PageSpeed Insights",
    url: "https://pagespeed.web.dev/",
  },
  posthog: {
    name: "PostHog",
    url: "https://us.posthog.com/",
  },
  businessProfile: {
    name: "Google Business Profile",
    url: "https://business.google.com/",
  },
};

type ApiSourceKey = keyof typeof API_SOURCES;

interface ApiSourceBadgeProps {
  sources: ApiSourceKey[];
  urlOverrides?: Partial<Record<ApiSourceKey, string>>;
}

export function ApiSourceBadge({ sources, urlOverrides }: ApiSourceBadgeProps) {
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-[var(--muted)]">
      <span className="sr-only">데이터 소스:</span>
      {sources.map((key) => {
        const src = API_SOURCES[key];
        const href = urlOverrides?.[key] ?? src.url;
        return (
          <a
            key={key}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--background)] px-2.5 py-1 text-xs text-[var(--muted)] transition-colors hover:border-[var(--color-primary-light)] hover:text-[var(--color-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 md:min-h-7"
          >
            {src.name}
            <ExternalLink className="h-3 w-3" aria-hidden="true" />
          </a>
        );
      })}
    </div>
  );
}
