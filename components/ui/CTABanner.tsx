import { ArrowRight, Phone } from "lucide-react";
import { getSiteClinic, type ResolvedSiteClinic } from "@/lib/site-config-supabase";
import { FadeIn } from "@/components/ui/Motion";
import { TrackedAnchor } from "@/components/analytics/TrackedAnchor";
import { TrackedLink } from "@/components/analytics/TrackedLink";
import { CtaBannerStatusNote } from "@/components/clinic-status/CtaBannerStatusNote";

interface CTABannerProps {
  heading: string;
  description: string;
  pageType?: string;
  slug?: string;
  clinic?: Pick<ResolvedSiteClinic, "phone" | "phoneHref">;
}

export async function CTABanner({
  heading,
  description,
  pageType,
  slug,
  clinic,
}: CTABannerProps) {
  const resolvedClinic = clinic ?? (await getSiteClinic());
  const properties = {
    cta_location: "cta_banner",
    page_type: pageType,
    slug,
  };

  return (
    <section className="relative overflow-hidden bg-[var(--color-primary)] px-4 py-16 text-center text-white md:py-24">
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-br from-transparent via-transparent to-[var(--color-gold)]/10" />
      <FadeIn>
        <div className="relative mx-auto max-w-2xl">
          <h2 className="font-headline mb-4 text-3xl font-bold leading-tight md:text-4xl">
            {heading}
          </h2>
          <p className="mb-8 text-base leading-relaxed text-white/80 md:text-lg">{description}</p>
          <div className="flex flex-col items-center justify-center gap-4 sm:flex-row">
            <TrackedLink
              href="/contact"
              event="cta_contact_click"
              properties={properties}
              className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-base font-medium text-[var(--color-primary)] transition-colors hover:bg-white/90"
            >
              상담 문의
              <ArrowRight size={18} />
            </TrackedLink>
            <TrackedAnchor
              href={resolvedClinic.phoneHref}
              event="cta_phone_click"
              properties={properties}
              className="inline-flex items-center gap-2 rounded-full bg-white px-8 py-4 text-base font-medium text-[var(--color-primary)] transition-colors hover:bg-white/90"
              aria-label={`전화 상담 ${resolvedClinic.phone}`}
            >
              <Phone size={18} aria-hidden="true" />
              전화 상담 {resolvedClinic.phone}
            </TrackedAnchor>
          </div>
          <CtaBannerStatusNote pageType={pageType} slug={slug} />
        </div>
      </FadeIn>
    </section>
  );
}
