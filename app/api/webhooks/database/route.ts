import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { revalidateBlogCaches } from "@/app/api/admin/_lib/blog-cache";
import { revalidateSiteConfigCaches } from "@/app/api/admin/_lib/public-cache";
import { BLOG_SLUG_REGEX } from "@/lib/blog-validation";
import { normalizeBlogCategory } from "@/lib/blog/category-slugs";
import { BLOG_CATEGORY_LABELS_LIST, BLOG_CATEGORY_SLUGS } from "@/lib/blog/types";
import { timingSafeStringEqual } from "@/lib/secret-compare";
import { INSURANCE_INSURERS_TYPE } from "@/lib/site-config-supabase";
import { HOURS_EXCEPTIONS_TYPE } from "@/lib/site-hours-storage";

const blogRecord = z.object({
  slug: z.string().regex(BLOG_SLUG_REGEX),
  category: z.enum([...BLOG_CATEGORY_SLUGS, ...BLOG_CATEGORY_LABELS_LIST])
    .transform((value) => normalizeBlogCategory(value) ?? undefined),
  published: z.boolean(),
});

const configRecord = z.object({
  type: z.enum([
    "links",
    "clinic",
    "hours",
    HOURS_EXCEPTIONS_TYPE,
    "holidays",
    INSURANCE_INSURERS_TYPE,
    "schedule",
    "theme",
  ]),
});

const eventSchema = z.object({
  schema: z.literal("public"),
  type: z.enum(["INSERT", "UPDATE", "DELETE"]),
  table: z.enum(["blog_posts", "site_config"]),
  record: z.unknown(),
  old_record: z.unknown(),
});

export async function POST(request: Request) {
  const secret = process.env.DATABASE_WEBHOOK_SECRET;
  const authorization = request.headers.get("authorization");
  if (!secret || !authorization || !timingSafeStringEqual(authorization, `Bearer ${secret}`)) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const event = eventSchema.safeParse(await request.json().catch(() => null));
  if (!event.success) {
    return Response.json({ error: "Invalid database event" }, { status: 400 });
  }

  const { type, table, record, old_record: oldRecord } = event.data;
  const records = type === "INSERT" ? [record] : type === "DELETE" ? [oldRecord] : [oldRecord, record];

  try {
    if (table === "blog_posts") {
      const rows = blogRecord.array().safeParse(records);
      if (!rows.success) {
        return Response.json({ error: "Invalid blog record" }, { status: 400 });
      }

      if (rows.data.some((row) => row.published)) {
        revalidateBlogCaches(rows.data, { expire: 0 });
      }
    } else {
      const rows = configRecord.array().safeParse(records);
      if (!rows.success) {
        return Response.json({ error: "Invalid site config record" }, { status: 400 });
      }

      const configTypes = [...new Set(rows.data.map((row) => row.type))];
      revalidateSiteConfigCaches(configTypes);
    }

    return new Response(null, { status: 204 });
  } catch (error) {
    Sentry.captureException(error, {
      tags: { area: "cache-webhook", table, eventType: type },
    });
    console.error("[webhooks/database] cache revalidation failed", { table, type }, error);
    return Response.json({ error: "Cache revalidation failed" }, { status: 500 });
  }
}
