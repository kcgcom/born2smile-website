import Script from "next/script";
import { Analytics } from "@vercel/analytics/next";
import { getClinicJsonLd, serializeJsonLd } from "@/lib/jsonld";
import { PERFORMANCE_AUDIT_PARAM } from "@/lib/performance-audit";
import { getSiteClinic, getSiteHours, getSiteLinks } from "@/lib/site-config-supabase";
import { getSyncedKoreanHolidays } from "@/lib/korean-holidays-sync";
import { Header } from "@/components/layout/Header";
import { Footer } from "@/components/layout/Footer";
import { FloatingCTA } from "@/components/layout/FloatingCTA";
import { ClinicStatusProvider } from "@/components/clinic-status/ClinicStatusProvider";

export default async function PublicLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const [clinic, hours, links, syncedHolidays] = await Promise.all([
    getSiteClinic(),
    getSiteHours(),
    getSiteLinks(),
    getSyncedKoreanHolidays(),
  ]);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: serializeJsonLd(getClinicJsonLd({ clinic, hours, links })),
        }}
      />
      <ClinicStatusProvider hours={hours} dynamicHolidays={syncedHolidays.holidays}>
        <Header clinic={clinic} />
        <main id="main-content">{children}</main>
        <Footer clinic={clinic} hours={hours} links={links} />
        <FloatingCTA clinic={clinic} hours={hours} />
      </ClinicStatusProvider>
      <Script
        src="https://www.googletagmanager.com/gtag/js?id=G-3ZDMMFGP6Z"
        strategy="lazyOnload"
      />
      <Script id="ga-init" strategy="lazyOnload">
        {`if (new URLSearchParams(window.location.search).get(${JSON.stringify(PERFORMANCE_AUDIT_PARAM)}) !== '1') {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function () { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('config', 'G-3ZDMMFGP6Z');
}`}
      </Script>
      <Script src="https://wcs.pstatic.net/wcslog.js" strategy="lazyOnload" />
      <Script id="naver-analytics" strategy="lazyOnload">
        {`if(!wcs_add) var wcs_add={};wcs_add["wa"]="c7ed6945ea77a8";if(window.wcs){wcs_do();}`}
      </Script>
      <Analytics />
    </>
  );
}
