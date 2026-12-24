-- 색인 상태 변경 이력(gsc_index_events) 테이블 제거 및 보존 기간 정리 함수 갱신

drop table if exists public.gsc_index_events;

create or replace function public.cleanup_operational_retention()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  deleted_runs integer := 0;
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

  -- 접속 현황 화면은 최근 24시간만 조회하며, 90일 초과 미접속 브라우저 행을 정리한다.
  with deleted as (
    delete from public.admin_browser_presence
    where last_seen_at < now() - interval '90 days'
    returning 1
  )
  select count(*) into deleted_presence from deleted;

  return jsonb_build_object(
    'gsc_index_monitor_runs', deleted_runs,
    'admin_browser_presence', deleted_presence,
    'ran_at', now()
  );
end;
$$;

comment on function public.cleanup_operational_retention() is
  '운영 누적 이력(gsc_index_monitor_runs, admin_browser_presence) 보존 기간 정리. pg_cron 또는 service_role 전용.';
