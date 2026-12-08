-- Apply after the RPC-free PageSpeed deployment (in-memory Map + api_cache claimAutoDay) is live.
drop function if exists public.claim_pagespeed_measurement(text, boolean);
drop function if exists public.finish_pagespeed_measurement(text, uuid, jsonb);
drop table if exists public.pagespeed_measurement_runs;

-- Remove obsolete PageSpeed cache rows for removed or repointed targets.
delete from public.api_cache
where key in (
  'psi-latest-implant-mobile',
  'psi-latest-implant-desktop',
  'psi-auto-lock-implant-mobile',
  'psi-auto-lock-implant-desktop'
)
   or (
     key in ('psi-latest-blog-mobile', 'psi-latest-blog-desktop')
     and coalesce(data ->> 'url', '') <> 'https://www.born2smile.co.kr/blog'
   );
