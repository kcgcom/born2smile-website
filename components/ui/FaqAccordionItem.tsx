import Link from "next/link";
import { ArrowRight, ExternalLink } from "lucide-react";
import { TrackedFaq } from "@/components/analytics/TrackedFaq";

export interface FaqAccordionEntry {
  id: string;
  q: string;
  a: string;
  link?: { href: string; label: string };
  source?: { href: string; label: string };
}

export function FaqAccordionItem({
  item,
  surface,
}: {
  item: FaqAccordionEntry;
  surface: "faq" | "treatment";
}) {
  return (
    <TrackedFaq id={item.id} surface={surface}>
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 p-5 font-medium text-[var(--foreground)] [&::-webkit-details-marker]:hidden">
        <span>{item.q}</span>
        <ArrowRight
          size={16}
          aria-hidden="true"
          className="shrink-0 text-[var(--muted-light)] transition-transform group-open:rotate-90"
        />
      </summary>
      <div className="border-t border-[var(--border)] px-5 py-4 text-base leading-relaxed text-[var(--foreground)]">
        <p>{item.a}</p>
        {(item.link || item.source) && (
          <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
            {item.link ? (
              <Link
                href={item.link.href}
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-[var(--color-primary)] hover:underline"
              >
                {item.link.label}
                <ArrowRight size={14} aria-hidden="true" />
              </Link>
            ) : null}
            {item.source ? (
              <Link
                href={item.source.href}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-sky-700 hover:underline"
              >
                {item.source.label}
                <ExternalLink size={14} aria-hidden="true" />
                <span className="sr-only">(새 창)</span>
              </Link>
            ) : null}
          </div>
        )}
      </div>
    </TrackedFaq>
  );
}
