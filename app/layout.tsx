import type { Metadata, Viewport } from "next";
import { pretendard, notoSerifKR, gowunBatang } from "@/lib/fonts";
import { SEO, CLINIC, BASE_URL } from "@/lib/constants";
import { AdminAuthProvider } from "@/components/admin/AdminAuthProvider";
import { SEASON_THEME_SCHEDULES } from "@/components/themes/season-schedules";
import "./globals.css";

export const viewport: Viewport = {
  viewportFit: "cover",
};

export const metadata: Metadata = {
  metadataBase: new URL(BASE_URL),
  title: {
    default: SEO.defaultTitle,
    template: SEO.titleTemplate,
  },
  description: SEO.defaultDescription,
  keywords: [...SEO.keywords],
  openGraph: {
    title: SEO.defaultTitle,
    description: SEO.ogDescription,
    siteName: CLINIC.name,
    locale: "ko_KR",
    type: "website",
    images: [
      {
        url: "/images/og-image.jpg",
        width: 1200,
        height: 630,
        alt: CLINIC.name,
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: SEO.defaultTitle,
    description: SEO.ogDescription,
    images: ["/images/og-image.jpg"],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  verification: {
    other: { "naver-site-verification": "naverab813eb712958782be6b173969ecc817" },
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="ko"
      className={`${pretendard.variable} ${notoSerifKR.variable} ${gowunBatang.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Safari가 hydration 전에 본문을 자동 링크로 바꾸지 않도록 한다. */}
        <meta name="format-detection" content="telephone=no, date=no, email=no, address=no" />
        <meta name="theme-color" content="#2563EB" />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="서울본치과 블로그"
          href="/feed.xml"
        />
        <link rel="dns-prefetch" href="https://www.googletagmanager.com" />
        {/* 관리자 트래픽 GA 제외 — GA 스크립트 로드 전에 실행 */}
        {/* /admin·/staff 경로 또는 관리자 로그인 브라우저에서 GA 비활성화 */}
        <script
          dangerouslySetInnerHTML={{
            __html: `try{var p=location.pathname;if(p.startsWith("/admin")||p==="/staff"||p.startsWith("/staff/")||localStorage.getItem("born2smile-admin")==="1")window["ga-disable-G-3ZDMMFGP6Z"]=true}catch(e){}`,
          }}
        />
        {/* 첫 페인트 전 KST 시즌 테마를 html[data-season-theme]에 적용해 CLS·깜빡임 방지 */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var s=${JSON.stringify(
              SEASON_THEME_SCHEDULES.map((t) => [t.id, t.startMonth * 100 + t.startDay, t.endMonth * 100 + t.endDay]),
            )};var p=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Seoul",month:"numeric",day:"numeric"}).formatToParts(new Date());var m=Number(p.find(function(x){return x.type==="month"}).value);var d=Number(p.find(function(x){return x.type==="day"}).value);var c=m*100+d;for(var i=0;i<s.length;i++){var a=s[i][1],b=s[i][2];if(a<=b?c>=a&&c<=b:c>=a||c<=b){document.documentElement.dataset.seasonTheme=s[i][0];return}}delete document.documentElement.dataset.seasonTheme}catch(e){}})();`,
          }}
        />
        {/* 카카오톡·네이버 등 Android 인앱 WebView의 textZoom만 선별 보정 */}
        {/* 일반 브라우저의 사용자 접근성 텍스트 확대(WCAG 1.4.4)는 존중하고, Android WebView 강제 줌만 역보정 */}
        {/* 100px 기준 측정 → 줌 비율 감지 → html root font-size 역보정 (rem 기반 전체 적용) */}
        {/* 6중 타이밍: 즉시 + DOMContentLoaded + double-rAF + 100ms + 500ms + 2000ms */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var ua=navigator.userAgent||"";if(!(/Android/i.test(ua)&&/;\\s*wv\\)|KAKAOTALK|NAVER|DaumApps|Instagram|FBAN|FBAV|Line\\//i.test(ua)))return;var B=100;function m(){var d=document.documentElement,p=document.body||d,t=document.createElement("span");t.style.cssText="position:absolute!important;visibility:hidden!important;font-size:"+B+"px!important;line-height:normal!important;padding:0!important;margin:0!important;border:0!important;left:-9999px!important;top:0!important";p.appendChild(t);var s=parseFloat(getComputedStyle(t).fontSize);t.remove();return s}function f(){var r=m()/B;if(Math.abs(r-1)>0.01){document.documentElement.style.setProperty("font-size",(100/r)+"%","important")}}f();document.readyState==="loading"?document.addEventListener("DOMContentLoaded",f):f();typeof requestAnimationFrame!=="undefined"&&requestAnimationFrame(function(){requestAnimationFrame(f)});setTimeout(f,100);setTimeout(f,500);setTimeout(f,2000)})();`,
          }}
        />
      </head>
      <body>
        <AdminAuthProvider>{children}</AdminAuthProvider>
      </body>
    </html>
  );
}
