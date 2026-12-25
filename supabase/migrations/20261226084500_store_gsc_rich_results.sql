alter table public.gsc_index_status
  add column rich_results_verdict text,
  add column rich_results_error_count integer not null default 0,
  add column rich_results_issues jsonb not null default '[]'::jsonb;
