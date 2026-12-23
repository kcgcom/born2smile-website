begin;

alter table public.site_config
  drop constraint if exists site_config_type_check,
  add constraint site_config_type_check
    check (type in ('links', 'clinic', 'hours', 'hours-exceptions', 'holidays', 'insurance-insurers', 'schedule', 'theme'));

commit;
