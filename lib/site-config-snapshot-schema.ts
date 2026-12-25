import { z } from "zod";

// Only fields already used on public pages may enter a local snapshot.
const clinic = z.object({
  name: z.string(), nameEn: z.string(), slogan: z.string(), phone: z.string(),
  address: z.string(), addressShort: z.string(), neighborhood: z.string(),
  landmarks: z.string(),
  businessNumber: z.string(), representative: z.string(),
}).partial();
const links = z.object({
  kakaoChannel: z.string(), instagram: z.string(), naverBlog: z.string(),
  naverMap: z.string(), kakaoMap: z.string(),
}).partial();
const hours = z.object({
  schedule: z.array(z.object({ day: z.string(), time: z.string(), open: z.boolean(), note: z.string().optional() })),
  exceptions: z.array(z.object({ date: z.string(), time: z.string(), open: z.boolean(), note: z.string().optional() })),
  lunchTime: z.string(), closedDays: z.string(), notice: z.string(),
}).partial();
const schedule = z.object({ publishDays: z.array(z.number().int().min(0).max(6)) }).partial();
const holidays = z.object({
  holidays: z.record(z.string(), z.string()),
  source: z.enum(["kasi", "google-ics", "static"]),
  syncedAt: z.string().nullable(),
  years: z.array(z.number().int()),
}).partial();
const insuranceInsurers = z.object({
  insurers: z.array(
    z.object({
      insurer: z.string(),
      forms: z.array(
        z.object({
          title: z.string(),
          officialUrl: z.string().nullable(),
        }),
      ),
    }),
  ),
}).partial();
const themePeriod = z.object({
  startMonth: z.number().int().min(1).max(12),
  startDay: z.number().int().min(1).max(31),
  endMonth: z.number().int().min(1).max(12),
  endDay: z.number().int().min(1).max(31),
});
const theme = z.object({
  mode: z.enum(["auto", "force-active", "force-off"]),
  forcedTheme: z.enum(["winter-night", "spring-blossom", "summer-ocean", "autumn-foliage"]),
  schedules: z.object({
    "winter-night": themePeriod,
    "spring-blossom": themePeriod,
    "summer-ocean": themePeriod,
    "autumn-foliage": themePeriod,
  }).partial(),
}).partial();

export const siteConfigDataSchema = z.object({
  clinic,
  links,
  hours,
  schedule,
  holidays,
  insuranceInsurers,
  theme,
}).partial();
export const siteConfigSnapshotSchema = z.object({
  version: z.literal(1), fetchedAt: z.string().datetime(),
  sourceOrigin: z.string().url(), data: siteConfigDataSchema,
});
export type SiteConfigData = z.infer<typeof siteConfigDataSchema>;
export const SITE_CONFIG_SNAPSHOT_PATH = ".cache/site-config/snapshot.json";
export const SITE_CONFIG_MAX_AGE_MS = 60 * 60 * 1000;
