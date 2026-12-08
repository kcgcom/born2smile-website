export const PAGESPEED_TARGETS = [
  { id: "home", label: "홈페이지", path: "" },
  { id: "blog", label: "건강칼럼", path: "/blog" },
  { id: "contact", label: "문의·예약", path: "/contact" },
] as const;

export type PageSpeedTarget = (typeof PAGESPEED_TARGETS)[number];
