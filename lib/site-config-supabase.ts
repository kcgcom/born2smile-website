import { cache } from "react";
import { unstable_cache, revalidateTag, unstable_noStore as noStore } from "next/cache";
import {
  IMMEDIATE_REVALIDATE_PROFILE,
  safeRevalidateTag as revalidateTagSafe,
  type CacheTagProfile,
} from "./cache-tags";
import { localSiteConfig, assertLiveSiteConfigWrite, readSiteConfigSnapshot, siteConfigSource } from "./site-config-local";
import { getTodayKST } from "./date";
import { siteHoursSchema } from "./blog-validation";
import {
  FIXTURE_KOREAN_HOLIDAYS,
  type DynamicHolidayMap,
  type HolidaySyncSource,
  type SiteHolidays,
} from "./korean-holidays";
import { readGlobalConfigHours, syncGlobalConfigHours } from "./site-hours-global-config";
import { HOURS_EXCEPTIONS_TYPE, mergeStoredSiteHours } from "./site-hours-storage";
import { getSupabaseAdmin } from "./supabase-admin";
import {
  defaultSiteThemeConfig,
  normalizeSiteThemeConfig,
  type SiteThemeConfig,
} from "@/components/themes/season-schedules";
import {
  CLINIC_BASE,
  CLINIC_INSURANCE_BASE,
  LINKS,
  HOURS,
  enrichClinicWithContact,
  type ClinicContactFields,
  type ClinicInsuranceFields,
} from "./constants";

const TABLE = "site_config";
const CACHE_TAG_LINKS = "site-config-links";
const CACHE_TAG_CLINIC = "site-config-clinic";
const CACHE_TAG_HOURS = "site-config-hours";
const CACHE_TAG_HOLIDAYS = "site-config-holidays";
const CACHE_TAG_INSURANCE_INSURERS = "site-config-insurance-insurers";
const CACHE_TAG_SCHEDULE = "site-config-schedule";
const CACHE_TAG_THEME = "site-config-theme";
export const INSURANCE_INSURERS_TYPE = "insurance-insurers";
const SITE_CONFIG_CACHE_TAGS = {
  links: CACHE_TAG_LINKS,
  clinic: CACHE_TAG_CLINIC,
  hours: CACHE_TAG_HOURS,
  [HOURS_EXCEPTIONS_TYPE]: CACHE_TAG_HOURS,
  holidays: CACHE_TAG_HOLIDAYS,
  [INSURANCE_INSURERS_TYPE]: CACHE_TAG_INSURANCE_INSURERS,
  schedule: CACHE_TAG_SCHEDULE,
  theme: CACHE_TAG_THEME,
};

export type SiteConfigCacheType = keyof typeof SITE_CONFIG_CACHE_TAGS;

export function expireSiteConfigCache(type: SiteConfigCacheType) {
  revalidateTag(SITE_CONFIG_CACHE_TAGS[type], IMMEDIATE_REVALIDATE_PROFILE);
}
const CACHE_TTL = 3600; // 1 hour
const SITE_LINK_KEYS = ["kakaoChannel", "instagram", "naverBlog", "naverMap", "kakaoMap"] as const;
const SITE_CLINIC_PUBLIC_KEYS = [
  "name",
  "nameEn",
  "slogan",
  "phone",
  "fax",
  "address",
  "addressShort",
  "neighborhood",
  "landmarks",
  "businessNumber",
  "representative",
] as const;
const SITE_CLINIC_ADMIN_KEYS = [
  ...SITE_CLINIC_PUBLIC_KEYS,
  "fax",
  "insurancePhone",
  "licenseNumber",
  "institutionNumber",
] as const;

function safeRevalidateTag(tag: string, profile: CacheTagProfile = IMMEDIATE_REVALIDATE_PROFILE) {
  return revalidateTagSafe(tag, "site-config-supabase", profile);
}

function pickPublicSiteClinic(data: Record<string, unknown> | null | undefined): Partial<SiteClinic> {
  if (!data) return {};

  return SITE_CLINIC_PUBLIC_KEYS.reduce<Partial<SiteClinic>>((acc, key) => {
    const value = data[key];
    if (typeof value === "string") {
      acc[key] = value;
    }
    return acc;
  }, {});
}

function pickAdminSiteClinic(data: Record<string, unknown> | null | undefined): Partial<AdminSiteClinic> {
  if (!data) return {};

  return SITE_CLINIC_ADMIN_KEYS.reduce<Partial<AdminSiteClinic>>((acc, key) => {
    const value = data[key];
    if (typeof value === "string") {
      acc[key] = value;
    }
    return acc;
  }, {});
}

function pickSiteLinks(data: Record<string, unknown> | null | undefined): Partial<SiteLinks> {
  if (!data) return {};

  return SITE_LINK_KEYS.reduce<Partial<SiteLinks>>((acc, key) => {
    const value = data[key];
    if (typeof value === "string") {
      acc[key] = value;
    }
    return acc;
  }, {});
}

function defaultSiteHolidays(): SiteHolidays {
  return {
    holidays: {},
    source: "static",
    syncedAt: null,
    years: [],
  };
}

function pickSiteHolidays(data: Record<string, unknown> | null | undefined): SiteHolidays {
  if (!data) return defaultSiteHolidays();
  const rawMap = data.holidays;
  const holidays: DynamicHolidayMap = {};
  if (rawMap && typeof rawMap === "object" && !Array.isArray(rawMap)) {
    for (const [date, name] of Object.entries(rawMap as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(date) && typeof name === "string" && name.trim()) {
        holidays[date] = name.trim();
      }
    }
  }
  const source: HolidaySyncSource =
    data.source === "kasi" || data.source === "google-ics" || data.source === "static"
      ? data.source
      : Object.keys(holidays).length > 0
        ? "kasi"
        : "static";
  const syncedAt = typeof data.syncedAt === "string" ? data.syncedAt : null;
  const years = Array.isArray(data.years)
    ? data.years.filter((y): y is number => typeof y === "number" && Number.isInteger(y))
    : [];
  return { holidays, source, syncedAt, years };
}

// =============================================================
// Type Definitions
// =============================================================

export type SiteLinks = {
  kakaoChannel: string;
  instagram: string;
  naverBlog: string;
  naverMap: string;
  kakaoMap: string;
};

export type SiteClinic = {
  name: string;
  nameEn: string;
  slogan: string;
  phone: string;
  fax?: string;
  address: string;
  addressShort: string;
  neighborhood: string;
  landmarks: string;
  businessNumber: string;
  representative: string;
};

export type AdminSiteClinic = SiteClinic & ClinicInsuranceFields & { fax: string };

export type ResolvedSiteClinic = SiteClinic & ClinicContactFields;

export type SiteHours = {
  schedule: Array<{ day: string; time: string; open: boolean; note?: string }>;
  exceptions: Array<{ date: string; open: boolean; time: string; note?: string }>;
  lunchTime: string;
  closedDays: string;
  notice: string;
};

export type PublicSiteHours = SiteHours & { needsVisitConfirmation?: true };

export type SiteSchedule = {
  publishDays: number[]; // 0=일, 1=월, ..., 6=토
};

export type SiteConfigDraftBundle = {
  links: SiteLinks;
  clinic: AdminSiteClinic;
  hours: SiteHours;
  holidays: SiteHolidays;
};

// =============================================================
// Read Functions
// =============================================================

async function readSiteConfigRowsLive() {
  const { data, error } = await getSupabaseAdmin()
    .from(TABLE)
    .select("type, data")
    .in("type", ["links", "clinic", "hours", HOURS_EXCEPTIONS_TYPE, "holidays", "theme"]);
  if (error) throw new Error("Site config read failed", { cause: error });

  return Object.fromEntries(data.map((row) => [row.type, row.data]));
}

async function readSiteConfigLive() {
  const rows = await readSiteConfigRowsLive();
  return {
    links: { ...LINKS, ...pickSiteLinks(rows.links) },
    clinic: { ...CLINIC_BASE, ...pickPublicSiteClinic(rows.clinic as Record<string, unknown> | undefined) },
    hours: { ...defaultSiteHours(), ...mergeStoredSiteHours(rows.hours, rows[HOURS_EXCEPTIONS_TYPE]) },
    holidays: pickSiteHolidays(rows.holidays as Record<string, unknown> | undefined),
    theme: normalizeSiteThemeConfig(rows.theme),
  };
}

async function readSiteConfigDraftBundleLive(): Promise<SiteConfigDraftBundle> {
  const rows = await readSiteConfigRowsLive();
  return {
    links: { ...LINKS, ...pickSiteLinks(rows.links) },
    clinic: {
      ...CLINIC_BASE,
      ...CLINIC_INSURANCE_BASE,
      ...pickAdminSiteClinic(rows.clinic as Record<string, unknown> | undefined),
    },
    hours: { ...defaultSiteHours(), ...mergeStoredSiteHours(rows.hours, rows[HOURS_EXCEPTIONS_TYPE]) },
    holidays: pickSiteHolidays(rows.holidays as Record<string, unknown> | undefined),
  };
}

async function readSiteClinicDraftLive(): Promise<AdminSiteClinic> {
  const { data: row, error } = await getSupabaseAdmin()
    .from(TABLE)
    .select("data")
    .eq("type", "clinic")
    .maybeSingle();
  if (error) throw new Error("Site config clinic read failed", { cause: error });

  return {
    ...CLINIC_BASE,
    ...CLINIC_INSURANCE_BASE,
    ...pickAdminSiteClinic(row?.data as Record<string, unknown> | undefined),
  };
}

const getPublicSiteConfigLive = cache(unstable_cache(
  readSiteConfigLive,
  ["site-config-public-v4"],
  {
    revalidate: CACHE_TTL,
    tags: [CACHE_TAG_LINKS, CACHE_TAG_CLINIC, CACHE_TAG_HOURS, CACHE_TAG_HOLIDAYS, CACHE_TAG_THEME],
  },
));

// =============================================================
// Write Functions
// =============================================================

async function replaceSiteConfigRow(
  type: "holidays" | "theme" | typeof INSURANCE_INSURERS_TYPE,
  data: unknown,
  updatedBy: string,
  cacheTag: string,
): Promise<void> {
  assertLiveSiteConfigWrite();
  const { error: writeError } = await getSupabaseAdmin()
    .from(TABLE)
    .upsert({
      type,
      data,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
    }, { onConflict: "type" });
  if (writeError) throw writeError;
  safeRevalidateTag(cacheTag);
}

export type SiteConfigWriteOptions = {
  skipIfUnchanged?: boolean;
};

export type SiteHoursSyncStatus = "synced" | "failed" | "not-configured" | "unchanged";

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function areJsonValuesEqual(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) || Array.isArray(b)) {
    if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return false;
    return a.every((item, index) => areJsonValuesEqual(item, b[index]));
  }
  if (!isPlainObject(a) || !isPlainObject(b)) return false;

  const keysA = Object.keys(a).filter((key) => a[key] !== undefined);
  const keysB = Object.keys(b).filter((key) => b[key] !== undefined);
  if (keysA.length !== keysB.length) return false;

  return keysA.every(
    (key) => Object.prototype.hasOwnProperty.call(b, key) && areJsonValuesEqual(a[key], b[key]),
  );
}

async function upsertSiteConfigRow(
  type: "links" | "clinic" | "schedule",
  merge: (current: Record<string, unknown>) => unknown,
  updatedBy: string,
  cacheTag: string,
  options?: SiteConfigWriteOptions,
): Promise<boolean> {
  assertLiveSiteConfigWrite();
  const admin = getSupabaseAdmin();
  const { data: current, error: readError } = await admin
    .from(TABLE)
    .select("data")
    .eq("type", type)
    .maybeSingle();
  if (readError) throw readError;
  const merged = merge((current?.data ?? {}) as Record<string, unknown>);
  if (options?.skipIfUnchanged && current !== null && areJsonValuesEqual(current.data, merged)) {
    return false;
  }
  const { error: writeError } = await admin
    .from(TABLE)
    .upsert({
      type,
      data: merged,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
    }, { onConflict: "type" });
  if (writeError) throw writeError;
  safeRevalidateTag(cacheTag);
  return true;
}

export async function updateSiteLinks(
  data: Partial<SiteLinks>,
  updatedBy: string,
  options?: SiteConfigWriteOptions,
): Promise<boolean> {
  return upsertSiteConfigRow(
    "links",
    (current) => ({
      ...LINKS,
      ...pickSiteLinks(current),
      ...pickSiteLinks(data as Record<string, unknown>),
    }),
    updatedBy,
    CACHE_TAG_LINKS,
    options,
  );
}

export async function updateSiteClinic(
  data: Partial<AdminSiteClinic>,
  updatedBy: string,
  options?: SiteConfigWriteOptions,
): Promise<boolean> {
  return upsertSiteConfigRow(
    "clinic",
    (current) => ({
      ...pickAdminSiteClinic(current),
      ...pickAdminSiteClinic(data as Record<string, unknown>),
    }),
    updatedBy,
    CACHE_TAG_CLINIC,
    options,
  );
}

export async function updateSiteHours(
  data: Partial<SiteHours>,
  updatedBy: string,
  options?: SiteConfigWriteOptions,
): Promise<SiteHoursSyncStatus> {
  assertLiveSiteConfigWrite();
  const admin = getSupabaseAdmin();
  const { exceptions, ...regularHours } = data;
  if (exceptions !== undefined) {
    const hasRegularHours = Object.keys(regularHours).length > 0;
    const metadata = { updated_at: new Date().toISOString(), updated_by: updatedBy };
    const exceptionRow = { type: HOURS_EXCEPTIONS_TYPE, data: { exceptions }, ...metadata };

    let rowsToUpsert: Array<{ type: string; data: unknown; updated_at: string; updated_by: string }>;
    if (options?.skipIfUnchanged) {
      const targetTypes = hasRegularHours ? ["hours", HOURS_EXCEPTIONS_TYPE] : [HOURS_EXCEPTIONS_TYPE];
      const { data: existingRows, error: readError } = await admin
        .from(TABLE)
        .select("type, data")
        .in("type", targetTypes);
      if (readError) throw readError;

      const existingRegular = existingRows?.find((row) => row.type === "hours") ?? null;
      const existingExceptions = existingRows?.find((row) => row.type === HOURS_EXCEPTIONS_TYPE) ?? null;

      rowsToUpsert = [];
      if (hasRegularHours && (!existingRegular || !areJsonValuesEqual(existingRegular.data, regularHours))) {
        rowsToUpsert.push({ type: "hours", data: regularHours, ...metadata });
      }
      if (!existingExceptions || !areJsonValuesEqual(existingExceptions.data, { exceptions })) {
        rowsToUpsert.push(exceptionRow);
      }
      if (rowsToUpsert.length === 0) {
        return "unchanged";
      }
    } else {
      rowsToUpsert = hasRegularHours
        ? [{ type: "hours", data: regularHours, ...metadata }, exceptionRow]
        : [exceptionRow];
    }

    const { error } = await admin.from(TABLE).upsert(rowsToUpsert, { onConflict: "type" });
    if (error) throw error;
    return syncSavedSiteHours();
  }

  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: current, error: readError } = await admin
      .from(TABLE)
      .select("data, updated_at")
      .eq("type", "hours")
      .maybeSingle();
    if (readError) throw readError;

    const mergedRegular = { ...(current?.data ?? {}), ...regularHours };
    if (options?.skipIfUnchanged && current !== null && areJsonValuesEqual(current.data, mergedRegular)) {
      return "unchanged";
    }

    const previousTime = current ? Date.parse(current.updated_at) : 0;
    const change = {
      data: mergedRegular,
      updated_at: new Date(Math.max(Date.now(), previousTime + 1)).toISOString(),
      updated_by: updatedBy,
    };
    const write = current
      ? admin.from(TABLE).update(change).eq("type", "hours").eq("updated_at", current.updated_at)
      : admin.from(TABLE).upsert({ type: "hours", ...change }, { onConflict: "type", ignoreDuplicates: true });
    const { data: updated, error: writeError } = await write.select("type").maybeSingle();
    if (writeError) throw writeError;
    if (updated) return syncSavedSiteHours();
  }
  throw new Error("다른 사용자가 진료시간을 수정 중입니다. 잠시 후 다시 저장해 주세요.");
}

async function syncSavedSiteHours(): Promise<"synced" | "failed" | "not-configured"> {
  safeRevalidateTag(CACHE_TAG_HOURS, { expire: 0 });
  try {
    return await republishSiteHoursFallback() ? "synced" : "not-configured";
  } catch {
    console.error("[site-config] clinic hours saved; Global Config synchronization failed");
    return "failed";
  }
}

export async function republishSiteHoursFallback(): Promise<boolean> {
  assertLiveSiteConfigWrite();
  const admin = getSupabaseAdmin();
  return syncGlobalConfigHours(async () => {
    const { data: rows, error } = await admin
      .from(TABLE).select("type, data").in("type", ["hours", HOURS_EXCEPTIONS_TYPE]);
    if (error || !rows.length) throw new Error("Clinic hours synchronization source read failed");
    const regular = rows.find(row => row.type === "hours");
    const exceptions = rows.find(row => row.type === HOURS_EXCEPTIONS_TYPE);
    const hours = siteHoursSchema.parse({ ...defaultSiteHours(), ...mergeStoredSiteHours(regular?.data, exceptions?.data) });
    return { hours, version: JSON.stringify(hours) };
  });
}

// =============================================================
// Schedule (Publish Schedule)
// =============================================================

const DEFAULT_SCHEDULE: SiteSchedule = { publishDays: [1, 3, 5] }; // 월, 수, 금

async function getSiteScheduleLive(): Promise<SiteSchedule> {
  const { data: row, error } = await getSupabaseAdmin()
    .from(TABLE)
    .select("data")
    .eq("type", "schedule")
    .maybeSingle();
  if (error) throw new Error("Site config schedule read failed", { cause: error });
  return { ...DEFAULT_SCHEDULE, ...(row?.data as Partial<SiteSchedule> | undefined) };
}

export async function updateSiteSchedule(
  data: SiteSchedule,
  updatedBy: string,
): Promise<void> {
  await upsertSiteConfigRow(
    "schedule",
    (current) => ({ ...current, ...data }),
    updatedBy,
    CACHE_TAG_SCHEDULE,
  );
}

export async function updateSiteHolidays(
  data: SiteHolidays,
  updatedBy: string,
): Promise<void> {
  return replaceSiteConfigRow(
    "holidays",
    data,
    updatedBy,
    CACHE_TAG_HOLIDAYS,
  );
}

export async function updateSiteInsuranceInsurers(
  insurers: unknown[],
  updatedBy: string,
): Promise<void> {
  return replaceSiteConfigRow(
    INSURANCE_INSURERS_TYPE,
    { insurers },
    updatedBy,
    CACHE_TAG_INSURANCE_INSURERS,
  );
}

export async function updateSiteTheme(
  data: SiteThemeConfig,
  updatedBy: string,
): Promise<void> {
  return replaceSiteConfigRow(
    "theme",
    normalizeSiteThemeConfig(data),
    updatedBy,
    CACHE_TAG_THEME,
  );
}


// Fallbacks run outside unstable_cache: a transient database failure must not
// replace the persistent cache with code defaults. Existing stale values can
// still be served by Next during a failed background refresh.
async function readLiveOrDefaults<T>(type: string, read: () => Promise<T>, defaults: () => T): Promise<T> {
  try {
    return await read();
  } catch {
    noStore();
    console.error("[site-config] live read failed; using uncached defaults", { type });
    return defaults();
  }
}

function defaultSiteHours(): SiteHours {
  return {
    schedule: HOURS.schedule.map((item) => ({ ...item })),
    exceptions: HOURS.exceptions.map((item) => ({ ...item })),
    lunchTime: HOURS.lunchTime, closedDays: HOURS.closedDays, notice: HOURS.notice,
  };
}

export const getSiteLinks = cache(async (): Promise<SiteLinks> => {
  const local = localSiteConfig();
  return local === null
    ? readLiveOrDefaults("links", async () => (await getPublicSiteConfigLive()).links, () => ({ ...LINKS }))
    : { ...LINKS, ...local.links };
});

export async function getSiteLinksDraft(): Promise<SiteLinks> {
  const local = localSiteConfig();
  return local === null ? (await readSiteConfigLive()).links : { ...LINKS, ...local.links };
}

export const getSiteClinicDraft = cache(async (): Promise<AdminSiteClinic> => {
  const local = localSiteConfig();
  return local === null
    ? readSiteClinicDraftLive()
    : { ...CLINIC_BASE, ...CLINIC_INSURANCE_BASE, ...pickPublicSiteClinic(local.clinic as Record<string, unknown> | undefined) };
});

export const getSiteClinic = cache(async (): Promise<ResolvedSiteClinic> => {
  const local = localSiteConfig();
  return local === null
    ? readLiveOrDefaults("clinic", async () => enrichClinicWithContact((await getPublicSiteConfigLive()).clinic), () => enrichClinicWithContact({ ...CLINIC_BASE }))
    : enrichClinicWithContact({ ...CLINIC_BASE, ...pickPublicSiteClinic(local.clinic as Record<string, unknown> | undefined) });
});

export const getSiteHoursDraft = cache(async (): Promise<SiteHours> => {
  const local = localSiteConfig();
  return local === null
    ? (await readSiteConfigLive()).hours
    : { ...defaultSiteHours(), ...local.hours };
});

export const getSiteHours = cache(async (): Promise<PublicSiteHours> => {
  const local = localSiteConfig();
  if (local !== null) return { ...defaultSiteHours(), ...local.hours };

  try {
    return (await getPublicSiteConfigLive()).hours;
  } catch {
    noStore();
    const hours = defaultSiteHours();
    const fallback = await readGlobalConfigHours().catch(() => {
      console.warn("[site-config] Global Config clinic hours unavailable");
      return null;
    });
    try {
      Object.assign(hours, fallback ?? readSiteConfigSnapshot().hours);
    } catch {
      console.warn("[site-config] deployed hours snapshot unavailable; using code defaults");
    }
    const today = getTodayKST();
    return {
      ...hours,
      exceptions: hours.exceptions.filter(({ date }) => date >= today),
      needsVisitConfirmation: true,
    };
  }
});

export async function getSiteSchedule(): Promise<SiteSchedule> {
  const local = localSiteConfig();
  return local === null
    ? getSiteScheduleLive()
    : { ...DEFAULT_SCHEDULE, ...local.schedule };
}

export const getSiteHolidays = cache(async (): Promise<SiteHolidays> => {
  const source = siteConfigSource();
  if (source === "fixture") {
    return {
      holidays: { ...FIXTURE_KOREAN_HOLIDAYS },
      source: "static",
      syncedAt: null,
      years: [2026, 2027],
    };
  }
  const local = localSiteConfig();
  if (local !== null) {
    return pickSiteHolidays(local.holidays as Record<string, unknown> | undefined);
  }
  return readLiveOrDefaults(
    "holidays",
    async () => (await getPublicSiteConfigLive()).holidays,
    defaultSiteHolidays,
  );
});

async function readSiteInsuranceInsurersLive(): Promise<unknown[] | null> {
  const { data: row, error } = await getSupabaseAdmin()
    .from(TABLE)
    .select("data")
    .eq("type", INSURANCE_INSURERS_TYPE)
    .maybeSingle();
  if (error) throw new Error("Site config insurance insurers read failed", { cause: error });
  const payload = row?.data as { insurers?: unknown } | null | undefined;
  return Array.isArray(payload?.insurers) ? payload.insurers : null;
}

const getSiteInsuranceInsurersLive = cache(unstable_cache(
  readSiteInsuranceInsurersLive,
  ["site-config-insurance-insurers-v1"],
  { revalidate: CACHE_TTL, tags: [CACHE_TAG_INSURANCE_INSURERS] },
));

export const getSiteInsuranceInsurers = cache(async (): Promise<unknown[] | null> => {
  const local = localSiteConfig();
  if (local !== null) {
    return Array.isArray(local.insuranceInsurers?.insurers)
      ? local.insuranceInsurers.insurers
      : null;
  }
  return readLiveOrDefaults("insurance-insurers", getSiteInsuranceInsurersLive, () => null);
});

export async function getSiteInsuranceInsurersDraft(): Promise<unknown[] | null> {
  const local = localSiteConfig();
  if (local !== null) {
    return Array.isArray(local.insuranceInsurers?.insurers)
      ? local.insuranceInsurers.insurers
      : null;
  }
  return readSiteInsuranceInsurersLive();
}

export async function getSiteConfigDraftBundle(): Promise<SiteConfigDraftBundle> {
  const source = siteConfigSource();
  const local = localSiteConfig();
  if (local !== null) {
    return {
      links: { ...LINKS, ...local.links },
      clinic: {
        ...CLINIC_BASE,
        ...CLINIC_INSURANCE_BASE,
        ...pickAdminSiteClinic(local.clinic as Record<string, unknown> | undefined),
      },
      hours: { ...defaultSiteHours(), ...local.hours },
      holidays: source === "fixture"
        ? {
          holidays: { ...FIXTURE_KOREAN_HOLIDAYS },
          source: "static",
          syncedAt: null,
          years: [2026, 2027],
        }
        : pickSiteHolidays(local.holidays as Record<string, unknown> | undefined),
    };
  }
  return readSiteConfigDraftBundleLive();
}

export async function getSiteHolidaysDraft(): Promise<SiteHolidays> {
  const source = siteConfigSource();
  if (source === "fixture") {
    return {
      holidays: { ...FIXTURE_KOREAN_HOLIDAYS },
      source: "static",
      syncedAt: null,
      years: [2026, 2027],
    };
  }
  const local = localSiteConfig();
  if (local !== null) {
    return pickSiteHolidays(local.holidays as Record<string, unknown> | undefined);
  }
  return (await readSiteConfigLive()).holidays;
}

async function readSiteThemeDraftLive(): Promise<SiteThemeConfig> {
  const { data: row, error } = await getSupabaseAdmin()
    .from(TABLE)
    .select("data")
    .eq("type", "theme")
    .maybeSingle();
  if (error) throw new Error("Site config theme read failed", { cause: error });
  return normalizeSiteThemeConfig(row?.data);
}

export const getSiteTheme = cache(async (): Promise<SiteThemeConfig> => {
  const local = localSiteConfig();
  if (local !== null) {
    return normalizeSiteThemeConfig(local.theme);
  }
  return readLiveOrDefaults(
    "theme",
    async () => (await getPublicSiteConfigLive()).theme,
    defaultSiteThemeConfig,
  );
});

export async function getSiteThemeDraft(): Promise<SiteThemeConfig> {
  const local = localSiteConfig();
  if (local !== null) {
    return normalizeSiteThemeConfig(local.theme);
  }
  return readSiteThemeDraftLive();
}
