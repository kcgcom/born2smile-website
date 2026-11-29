import type { SiteHours } from "./site-config-supabase";

export const HOURS_EXCEPTIONS_TYPE = "hours-exceptions";

export function mergeStoredSiteHours(regular: unknown, exceptionSettings: unknown): Partial<SiteHours> {
  const regularHours = regular as Partial<SiteHours> | null | undefined;
  const separate = exceptionSettings as Pick<SiteHours, "exceptions"> | null | undefined;
  return separate?.exceptions === undefined ? { ...regularHours } : { ...regularHours, exceptions: separate.exceptions };
}
