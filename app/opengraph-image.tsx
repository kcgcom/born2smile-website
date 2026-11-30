import { createStandardOgImage } from "@/lib/og-image";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function Image() {
  return createStandardOgImage({
    accentColor: "#C9962B",
    brandLabel: "서울본치과 · SEOUL BORN DENTAL",
    title: "서울본치과",
    titleSize: 80,
    subtitle: "김포한강신도시 믿을 수 있는 치과",
    subtitleSize: 28,
  });
}
