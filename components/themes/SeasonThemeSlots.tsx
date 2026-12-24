import type { ReactNode } from "react";
import {
  WinterNightAtmosphere,
  WinterNightBadge,
  WinterNightLetterTopAccent,
  WinterNightLetterSeal,
} from "./winter-night/WinterNightTheme";
import {
  SpringBlossomAtmosphere,
  SpringBlossomBadge,
  SpringBlossomLetterTopAccent,
  SpringBlossomLetterSeal,
} from "./spring-blossom/SpringBlossomTheme";

export function SeasonHeroSection({ children }: { children: ReactNode }) {
  return (
    <div className="relative flex min-h-[100dvh] items-center justify-center overflow-hidden bg-gradient-to-b from-[var(--color-primary)]/5 to-[var(--surface)] pt-22 pb-28 md:pt-18 md:pb-0">
      {children}
    </div>
  );
}

export function SeasonHeroAtmosphere() {
  return (
    <>
      <WinterNightAtmosphere />
      <SpringBlossomAtmosphere />
    </>
  );
}

export function SeasonHeroBadge() {
  return (
    <>
      <WinterNightBadge />
      <SpringBlossomBadge />
    </>
  );
}

export function SeasonLetterTopAccent() {
  return (
    <>
      <WinterNightLetterTopAccent />
      <SpringBlossomLetterTopAccent />
    </>
  );
}

export function SeasonLetterSeal() {
  return (
    <>
      <WinterNightLetterSeal />
      <SpringBlossomLetterSeal />
    </>
  );
}
