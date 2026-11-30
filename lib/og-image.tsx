import { ImageResponse } from "next/og";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { ReactElement } from "react";

export const OG_IMAGE_SIZE = { width: 1200, height: 630 } as const;

export const OG_CATEGORY_COLORS: Record<string, string> = {
  prevention: "#2563EB",
  restorative: "#15803D",
  prosthetics: "#7C3AED",
  implant: "#E11D48",
  orthodontics: "#A67B1E",
  pediatric: "#EA580C",
  "health-tips": "#0F766E",
};

export const OG_TREATMENT_COLORS: Record<string, string> = {
  implant: OG_CATEGORY_COLORS.implant,
  orthodontics: OG_CATEGORY_COLORS.orthodontics,
  prosthetics: OG_CATEGORY_COLORS.prosthetics,
  pediatric: OG_CATEGORY_COLORS.pediatric,
  restorative: OG_CATEGORY_COLORS.restorative,
  scaling: OG_CATEGORY_COLORS.prevention,
};

let cachedFonts: { name: string; data: Buffer; weight: 400 | 700 }[] | null = null;

export function getOgFonts() {
  if (!cachedFonts) {
    cachedFonts = [
      {
        name: "Pretendard",
        data: readFileSync(join(process.cwd(), "public/fonts/Pretendard-400.ttf")),
        weight: 400,
      },
      {
        name: "Pretendard",
        data: readFileSync(join(process.cwd(), "public/fonts/Pretendard-700.ttf")),
        weight: 700,
      },
    ];
  }
  return cachedFonts;
}

export function createOgImageResponse(element: ReactElement) {
  return new ImageResponse(element, {
    ...OG_IMAGE_SIZE,
    fonts: getOgFonts(),
  });
}

export interface StandardOgCardOptions {
  accentColor: string;
  brandLabel: string;
  badge?: string;
  title: string;
  titleSize?: number;
  subtitle: string;
  subtitleSize?: number;
  footerText?: string;
}

export function createStandardOgImage({
  accentColor,
  brandLabel,
  badge,
  title,
  titleSize = 80,
  subtitle,
  subtitleSize = 26,
  footerText = "www.born2smile.co.kr",
}: StandardOgCardOptions) {
  return createOgImageResponse(
    <div
      style={{
        background: "#0D1B2A",
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        padding: "56px 80px",
        position: "relative",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: 6,
          background: accentColor,
        }}
      />

      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: badge ? "space-between" : "flex-start",
          marginTop: 10,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <div
            style={{
              width: 8,
              height: 8,
              borderRadius: "50%",
              background: "#C9962B",
            }}
          />
          <span
            style={{
              color: "#C9962B",
              fontSize: 18,
              fontFamily: "Pretendard",
              fontWeight: 400,
            }}
          >
            {brandLabel}
          </span>
        </div>
        {badge ? (
          <div
            style={{
              background: accentColor,
              color: "#ffffff",
              borderRadius: 100,
              padding: "8px 20px",
              fontSize: 16,
              fontFamily: "Pretendard",
              fontWeight: 400,
            }}
          >
            {badge}
          </div>
        ) : null}
      </div>

      <div
        style={{
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            color: "#ffffff",
            fontSize: titleSize,
            fontFamily: "Pretendard",
            fontWeight: 700,
            lineHeight: 1.2,
          }}
        >
          {title}
        </div>
        <div
          style={{
            color: "rgba(255,255,255,0.55)",
            fontSize: subtitleSize,
            fontFamily: "Pretendard",
            fontWeight: 400,
            marginTop: 20,
          }}
        >
          {subtitle}
        </div>
      </div>

      <div
        style={{
          color: "rgba(255,255,255,0.25)",
          fontSize: 18,
          fontFamily: "Pretendard",
          fontWeight: 400,
        }}
      >
        {footerText}
      </div>
    </div>,
  );
}
