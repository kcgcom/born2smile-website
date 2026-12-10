import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createClient } from "@supabase/supabase-js";
import { normalizeBlogCategory } from "../lib/blog/category-slugs";
import { calculateBlogReadTime } from "../lib/blog/read-time";
import type { BlogBlock } from "../lib/blog/types";
import { loadLocalEnv } from "./_lib/env.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outFile = path.resolve(__dirname, "../lib/blog/generated/posts-snapshot.ts");

interface SnapshotRow {
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  category: string;
  tags: string[];
  date: string;
  date_modified: string | null;
  content: unknown[];
  read_time: string | null;
  published: boolean;
}

function buildOutput(rows: SnapshotRow[]) {
  const normalized = rows.map((row) => {
    const blocks = Array.isArray(row.content) ? row.content : [];
    return {
      category: normalizeBlogCategory(row.category) ?? row.category,
      slug: row.slug,
      title: row.title,
      subtitle: row.subtitle,
      excerpt: row.excerpt,
      tags: row.tags ?? [],
      date: row.date,
      dateModified: row.date_modified ?? undefined,
      blocks,
      readTime: row.read_time ?? calculateBlogReadTime(blocks as BlogBlock[]),
      published: row.published,
    };
  });

  return `// =============================================================
// 이 파일은 자동 생성됩니다. 직접 수정하지 마세요.
// 실행: bun run generate-blog-snapshot
// =============================================================

export interface BlogSnapshotPost {
  slug: string;
  title: string;
  subtitle: string;
  excerpt: string;
  category: string;
  tags: string[];
  date: string;
  dateModified?: string;
  blocks: unknown[];
  readTime: string;
  published: boolean;
}

export const BLOG_POSTS_SNAPSHOT: BlogSnapshotPost[] = ${JSON.stringify(normalized, null, 2)};
`;
}

async function main() {
  loadLocalEnv();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const snapshotRequired = process.env.BLOG_SNAPSHOT_REQUIRED === "true";

  if (!url || !key) {
    if (snapshotRequired) {
      throw new Error("빌드에 필요한 Supabase 환경변수가 없어 최신 blog snapshot을 생성할 수 없습니다.");
    }
    if (fs.existsSync(outFile)) {
      console.warn("⚠ Supabase 환경변수가 없어 기존 blog snapshot 파일을 유지합니다.");
      return;
    }

    const emptyOutput = buildOutput([]);
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, emptyOutput, "utf8");
    console.warn("⚠ Supabase 환경변수가 없어 빈 blog snapshot 파일을 생성했습니다.");
    return;
  }

  const supabase = createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data, error } = await supabase
    .from("blog_posts")
    .select("slug, title, subtitle, excerpt, category, tags, date, date_modified, content, read_time, published")
    .order("date", { ascending: false });

  if (error) {
    if (snapshotRequired) throw error;
    if (fs.existsSync(outFile)) {
      console.warn(`⚠ Snapshot 갱신 실패(${error.message}). 기존 blog snapshot 파일을 유지합니다.`);
      return;
    }
    throw error;
  }

  const output = buildOutput((data ?? []) as SnapshotRow[]);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, output, "utf8");
  console.log(`Generated blog snapshot for ${(data ?? []).length} posts → lib/blog/generated/posts-snapshot.ts`);
}

main().catch((error) => {
  console.error("Failed to generate blog snapshot:", error);
  process.exit(1);
});
