import { TREATMENTS } from "@/lib/constants";
import { createStandardOgImage, OG_TREATMENT_COLORS } from "@/lib/og-image";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export function generateStaticParams() {
  return TREATMENTS.map((t) => ({ slug: t.id }));
}

export default async function Image({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const treatment = TREATMENTS.find((t) => t.id === slug);

  return createStandardOgImage({
    accentColor: OG_TREATMENT_COLORS[slug] ?? "#2563EB",
    brandLabel: "서울본치과 · SEOUL BORN DENTAL",
    badge: "진료 안내",
    title: `김포 ${treatment?.name ?? "진료 안내"}`,
    titleSize: 72,
    subtitle: treatment?.shortDesc ?? "서울본치과 전문 진료",
    subtitleSize: 26,
  });
}
