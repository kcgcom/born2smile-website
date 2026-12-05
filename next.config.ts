import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER, PHASE_PRODUCTION_SERVER } from "next/constants";
import bundleAnalyzer from "@next/bundle-analyzer";
import { withSentryConfig } from "@sentry/nextjs";

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === "true",
});

const isVercel = process.env.VERCEL === "1";

function getSentryEnvironment() {
  if (!isVercel) return "development";
  const environment = process.env.VERCEL_ENV ?? process.env.VERCEL_TARGET_ENV;
  if (environment === "production" || environment === "development") return environment;
  return "preview";
}

const sentryEnvironment = getSentryEnvironment();

function getCspOrigins(...values: Array<string | undefined>) {
  return Array.from(new Set(values.flatMap((value) => {
    if (!value) return [];

    try {
      return [new URL(value).origin];
    } catch {
      return [];
    }
  })));
}

const posthogConnectSrc = getCspOrigins(
  process.env.NEXT_PUBLIC_POSTHOG_HOST,
  process.env.POSTHOG_BASE_URL,
);
const sentryConnectSrc = getCspOrigins(process.env.NEXT_PUBLIC_SENTRY_DSN)
  .filter((origin) => origin.startsWith("https://"));

const supabaseOrigin = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseImageOrigins = [
  "https://*.supabase.co",
  ...getCspOrigins(supabaseOrigin),
];

// Next.js 개발 번들은 HMR 및 디버깅을 위해 eval을 사용한다.
const devScriptEval = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";
const CSP = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${devScriptEval} https://dapi.kakao.com https://t1.daumcdn.net https://t1.kakaocdn.net https://apis.google.com https://www.gstatic.com https://www.googletagmanager.com https://static.cloudflareinsights.com https://us-assets.i.posthog.com https://eu-assets.i.posthog.com https://*.posthog.com https://wcs.pstatic.net https://ssl.pstatic.net`,
  "style-src 'self' 'unsafe-inline' https://*.i.posthog.com",
  [
    "img-src 'self' data: blob:",
    "https://*.daumcdn.net",
    "https://*.kakaocdn.net",
    "https://*.google-analytics.com",
    "https://www.googletagmanager.com",
    "https://*.g.doubleclick.net",
    "https://www.google.com",
    "https://www.google.co.kr",
    ...supabaseImageOrigins,
  ].join(" "),
  [
    "connect-src 'self'",
    "https://*.supabase.co",
    "https://accounts.google.com",
    "https://apis.google.com",
    "https://www.googleapis.com",
    "https://dapi.kakao.com",
    "https://*.google-analytics.com",
    "https://analytics.google.com",
    "https://*.analytics.google.com",
    "https://www.googletagmanager.com",
    "https://*.g.doubleclick.net",
    "https://www.google.com",
    "https://www.google.co.kr",
    "https://static.cloudflareinsights.com",
    "https://*.i.posthog.com",
    "https://*.posthog.com",
    "https://us.posthog.com",
    "https://eu.posthog.com",
    "https://wcs.naver.com",
    "https://nam.veta.naver.com",
    ...posthogConnectSrc,
    ...sentryConnectSrc,
  ].join(" "),
  "font-src 'self'",
  "frame-src 'self' https://accounts.google.com",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: sentryEnvironment,
  },
  outputFileTracingIncludes: {
    "/*": ["./.cache/site-config/snapshot.json"],
    "/api/pdf-preview-assets/**": [
      "./node_modules/pdfjs-dist/cmaps/**/*",
      "./node_modules/pdfjs-dist/standard_fonts/**/*",
      "./node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs",
    ],
  },
  allowedDevOrigins: ["born2smile.dev.born2smile.co.kr"],
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "born2smile.co.kr" }],
        destination: "https://www.born2smile.co.kr/:path*",
        permanent: true,
      },
      {
        source: "/admin/system/closures",
        destination: "/staff/closures",
        permanent: false,
      },
      {
        source: "/admin/analysis/search",
        destination: "/admin/operations/search",
        permanent: false,
      },
      {
        source: "/admin/analysis/traffic",
        destination: "/admin/operations/traffic",
        permanent: false,
      },
      {
        source: "/admin/analysis/business-profile",
        destination: "/admin/operations/business-profile",
        permanent: false,
      },
      {
        source: "/admin/system/settings",
        destination: "/admin/operations/settings",
        permanent: false,
      },
      {
        source: "/admin/analysis/indexing",
        destination: "/admin/system/indexing",
        permanent: false,
      },
      {
        source: "/admin/operations/indexnow",
        destination: "/admin/system/indexnow",
        permanent: false,
      },
      {
        source: "/admin/system/errors",
        destination: "/admin/system/overview",
        permanent: false,
      },
    ];
  },
  experimental: {
    optimizePackageImports: ["lucide-react"],
  },
  images: {
    minimumCacheTTL: 31536000, // 1년 — 정적 이미지 재방문 캐시 효율 극대화
    remotePatterns: [
      {
        protocol: "https",
        hostname: "**.supabase.co",
      },
    ],
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "Content-Security-Policy", value: CSP },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=()",
          },
          {
            key: "Strict-Transport-Security",
            value: "max-age=63072000; includeSubDomains; preload",
          },
        ],
      },
    ];
  },
};

const sentryBuildOptions = {
  org: process.env.SENTRY_ORG,
  project: process.env.SENTRY_PROJECT,
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
  release: isVercel ? {
    deploy: {
      env: sentryEnvironment,
      url: process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined,
    },
  } : undefined,
  sourcemaps: {
    disable: !process.env.SENTRY_AUTH_TOKEN,
  },
  webpack: {
    treeshake: {
      removeDebugLogging: true,
    },
    automaticVercelMonitors: Boolean(process.env.SENTRY_AUTH_TOKEN),
  },
};

export default function createNextConfig(phase: string): NextConfig {
  if (phase === PHASE_PRODUCTION_SERVER && process.env.SITE_CONFIG_DATA_SOURCE === "fixture") {
    throw new Error(
      "SITE_CONFIG_DATA_SOURCE=fixture는 개발 서버 전용입니다. pnpm dev를 사용하거나, 로컬 빌드를 실행할 때는 SITE_CONFIG_DATA_SOURCE=snapshot을 사용하세요.",
    );
  }

  const analyzedConfig = withBundleAnalyzer(nextConfig);
  if (phase === PHASE_DEVELOPMENT_SERVER) {
    return analyzedConfig;
  }

  return withSentryConfig({ ...analyzedConfig }, sentryBuildOptions);
}
