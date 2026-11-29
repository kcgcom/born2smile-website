begin;

alter table public.site_config
  drop constraint site_config_type_check,
  add constraint site_config_type_check
    check (type in ('links', 'clinic', 'hours', 'hours-exceptions', 'schedule'));

insert into public.site_config (type, data, updated_at, updated_by)
select 'hours-exceptions', jsonb_build_object('exceptions', data -> 'exceptions'), updated_at, updated_by
from public.site_config
where type = 'hours' and jsonb_typeof(data -> 'exceptions') = 'array'
on conflict (type) do nothing;

update public.site_config
set data = data - 'exceptions',
    updated_at = greatest(clock_timestamp(), updated_at + interval '1 millisecond')
where type = 'hours' and jsonb_typeof(data -> 'exceptions') = 'array';

commit;
