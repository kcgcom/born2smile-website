-- gsc_index_events 테이블 제거(20261225052500) 이후 read_gsc_active_sitemap()의 죽은 참조 제거
create or replace function public.read_gsc_active_sitemap(p_include_events boolean default false)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'urls', s.urls,
    'last_verified_at', s.last_verified_at,
    'hold_reason', s.hold_reason,
    'hold_since', s.hold_since,
    'hold_differences', s.hold_differences,
    'items', coalesce((
      select jsonb_agg(to_jsonb(item) order by item.path, item.url)
      from public.gsc_index_status as item
      where item.url = any(s.urls)
    ), '[]'::jsonb),
    'events', '[]'::jsonb
  )
  from public.gsc_index_sitemap as s
  where s.singleton;
$$;
