import { getSupabaseAdmin } from "./supabase-admin";

export async function readCacheJson<T>(key: string): Promise<T | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("api_cache")
    .select("data")
    .eq("key", key)
    .maybeSingle();
  if (error) throw error;
  return (data?.data as T | null) ?? null;
}

export async function writeCacheJson(
  key: string,
  data: unknown,
  fetchedAt = new Date().toISOString(),
): Promise<void> {
  const { error } = await getSupabaseAdmin()
    .from("api_cache")
    .upsert({ key, data, fetched_at: fetchedAt });
  if (error) throw error;
}

export async function readCacheJsonBatch<T>(keys: string[]): Promise<T[]> {
  if (keys.length === 0) return [];
  const uniqueKeys = [...new Set(keys)];
  const { data, error } = await getSupabaseAdmin()
    .from("api_cache")
    .select("data")
    .in("key", uniqueKeys);
  if (error) throw error;
  return (data ?? []).map((row) => row.data as T);
}

export async function listCacheJsonByPrefix<T>(prefix: string): Promise<T[]> {
  const escapedPrefix = prefix.replace(/[\\%_]/g, "\\$&");
  const { data, error } = await getSupabaseAdmin()
    .from("api_cache")
    .select("data")
    .like("key", `${escapedPrefix}%`);
  if (error) throw error;
  return (data ?? []).map((row) => row.data as T);
}
