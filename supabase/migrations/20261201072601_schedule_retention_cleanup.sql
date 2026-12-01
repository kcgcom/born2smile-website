-- 운영 누적 이력 테이블 보존 기간 정리 함수 및 주간 pg_cron 스케줄.
-- Supabase 공식 설치 절차에 따라 pg_cron 확장을 활성화하고 주간 정리 일정을 등록한다.

create extension if not exists pg_cron with schema pg_catalog;

grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

create or replace function public.cleanup_operational_retention()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_runs integer := 0;
  deleted_events integer := 0;
  deleted_presence integer := 0;
begin
  -- 실행 중 작업과 최근 10건은 항상 보존하고, 180일 초과 완료/실패 이력만 정리한다.
  with keep as (
    select id
    from public.gsc_index_monitor_runs
    order by created_at desc
    limit 10
  ), deleted as (
    delete from public.gsc_index_monitor_runs
    where status <> 'running'
      and created_at < now() - interval '180 days'
      and id not in (select id from keep)
    returning 1
  )
  select count(*) into deleted_runs from deleted;

  -- 관리자 화면 최대 표시량(최근 200건)은 항상 보존하고, 365일 초과 변경 이력을 정리한다.
  with keep as (
    select id
    from public.gsc_index_events
    order by id desc
    limit 200
  ), deleted as (
    delete from public.gsc_index_events
    where observed_at < now() - interval '365 days'
      and id not in (select id from keep)
    returning 1
  )
  select count(*) into deleted_events from deleted;

  -- 접속 현황 화면은 최근 24시간만 조회하며, 90일 초과 미접속 브라우저 행을 정리한다.
  with deleted as (
    delete from public.admin_browser_presence
    where last_seen_at < now() - interval '90 days'
    returning 1
  )
  select count(*) into deleted_presence from deleted;

  return jsonb_build_object(
    'gsc_index_monitor_runs', deleted_runs,
    'gsc_index_events', deleted_events,
    'admin_browser_presence', deleted_presence,
    'ran_at', now()
  );
end;
$$;

revoke all on function public.cleanup_operational_retention() from public, anon, authenticated;
grant execute on function public.cleanup_operational_retention() to service_role;

comment on function public.cleanup_operational_retention() is
  '운영 누적 이력(gsc_index_monitor_runs, gsc_index_events, admin_browser_presence) 보존 기간 정리. pg_cron 또는 service_role 전용.';

do $$
declare
  existing_job_id bigint;
  job_name constant text := 'born2smile-retention-cleanup';
begin
  if exists (select 1 from pg_namespace where nspname = 'cron')
     and to_regprocedure('cron.schedule(text,text,text)') is not null
     and to_regprocedure('cron.unschedule(bigint)') is not null then
    for existing_job_id in
      execute 'select jobid from cron.job where jobname = $1' using job_name
    loop
      execute 'select cron.unschedule($1)' using existing_job_id;
    end loop;

    -- 매주 월요일 KST 03:00 (일요일 UTC 18:00) 실행
    execute 'select cron.schedule($1, $2, $3)'
      using job_name, '0 18 * * 0', 'select public.cleanup_operational_retention();';
  else
    raise notice 'pg_cron 확장이 활성화되어 있지 않아 자동 일정을 등록하지 않았습니다. Supabase Dashboard에서 pg_cron 활성화 후 cron.schedule을 실행하세요.';
  end if;
end;
$$;
