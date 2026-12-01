-- DB 캐시 웹훅 트리거 활성 상태 및 최근 pg_net 전송 오류 요약 조회 함수.
-- 응답 본문/헤더/오류 원문 등 민감할 수 있는 필드는 반환하지 않고 집계와 타임스탬프·상태 코드만 반환한다.

create or replace function public.get_cache_webhook_health(p_lookback_hours integer default 24)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_hours integer := greatest(1, least(coalesce(p_lookback_hours, 24), 168));
  v_blog_trigger_active boolean := false;
  v_site_config_trigger_active boolean := false;
  v_pg_net_available boolean := to_regclass('net._http_response') is not null;
  v_total_count integer := 0;
  v_failed_count integer := 0;
  v_last_success_at timestamptz := null;
  v_last_failure_at timestamptz := null;
  v_last_failure_status integer := null;
  v_last_failure_timed_out boolean := null;
begin
  select exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'blog_posts'
      and t.tgname = 'born2smile_cache_webhook'
      and not t.tgisinternal
      and t.tgenabled <> 'D'
  ) into v_blog_trigger_active;

  select exists (
    select 1
    from pg_catalog.pg_trigger t
    join pg_catalog.pg_class c on c.oid = t.tgrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relname = 'site_config'
      and t.tgname = 'born2smile_cache_webhook'
      and not t.tgisinternal
      and t.tgenabled <> 'D'
  ) into v_site_config_trigger_active;

  if v_pg_net_available then
    execute $q$
      with recent as (
        select
          created,
          status_code,
          coalesce(timed_out, false) as timed_out,
          (
            coalesce(timed_out, false)
            or error_msg is not null
            or status_code is null
            or status_code < 200
            or status_code >= 300
          ) as is_failed
        from net._http_response
        where created >= now() - make_interval(hours => $1)
      ),
      latest_failure as (
        select created, status_code, timed_out
        from recent
        where is_failed
        order by created desc
        limit 1
      )
      select
        count(*)::integer,
        count(*) filter (where is_failed)::integer,
        max(created) filter (where not is_failed),
        (select created from latest_failure),
        (select status_code from latest_failure),
        (select timed_out from latest_failure)
      from recent
    $q$
      into
        v_total_count,
        v_failed_count,
        v_last_success_at,
        v_last_failure_at,
        v_last_failure_status,
        v_last_failure_timed_out
      using v_hours;
  end if;

  return jsonb_build_object(
    'lookback_hours', v_hours,
    'pg_net_available', v_pg_net_available,
    'blog_trigger_active', v_blog_trigger_active,
    'site_config_trigger_active', v_site_config_trigger_active,
    'total_count', coalesce(v_total_count, 0),
    'failed_count', coalesce(v_failed_count, 0),
    'last_success_at', v_last_success_at,
    'last_failure_at', v_last_failure_at,
    'last_failure_status', v_last_failure_status,
    'last_failure_timed_out', v_last_failure_timed_out,
    'checked_at', now()
  );
end;
$$;

revoke all on function public.get_cache_webhook_health(integer) from public, anon, authenticated;
grant execute on function public.get_cache_webhook_health(integer) to service_role;

comment on function public.get_cache_webhook_health(integer) is
  'DB 캐시 웹훅 트리거 활성 상태 및 최근 pg_net 전송 오류 요약 조회. service_role 전용.';
