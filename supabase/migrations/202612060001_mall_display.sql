-- A revocable, read-only capability for the physical Poeruum display.
-- Raw analytics remain private; no Realtime publication or ingestion changes.
create table public.mall_display_access (
  token_hash text primary key check (token_hash ~ '^[a-f0-9]{64}$'),
  label text not null,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '1 year'
);
alter table public.mall_display_access enable row level security;
revoke all on public.mall_display_access from public, anon, authenticated;

create function public.mall_display_snapshot(display_token text)
returns jsonb language plpgsql stable security definer set search_path = ''
as $$
declare
  capability text;
  snapshot_time timestamptz := statement_timestamp();
  output jsonb;
begin
  if display_token is null or length(display_token) not between 32 and 128 then
    raise exception 'Display access denied' using errcode = '42501';
  end if;
  select a.token_hash into capability from public.mall_display_access a
  where a.token_hash = encode(extensions.digest(display_token, 'sha256'), 'hex')
    and a.enabled and a.expires_at > snapshot_time;
  if capability is null then
    raise exception 'Display access denied' using errcode = '42501';
  end if;

  with visible_stores as materialized (
    select s.id, left(s.name,80) as name from public.stores s
    where s.is_published and s.owner_id is not null
      and lower(s.slug) not in ('test','kaubamaja')
      and (s.settings->'directoryVisible') is distinct from 'false'::jsonb
  ), recent as (
    select e.id, e.session_id, 'directory'::text as scope, e.event_name as action,
      s.id as store_id, s.name as store, left(e.product_name,120) as product, e.occurred_at
    from public.directory_analytics_events e
    left join visible_stores s on s.id=e.store_id
    where e.occurred_at > snapshot_time - interval '3 minutes' and e.occurred_at <= snapshot_time
      and e.event_name in ('page_view','store_click','product_click','search')
      and (e.store_id is null or s.id is not null)
    union all
    select e.id, e.session_id, 'store:' || e.store_id::text as scope, e.event_name as action,
      s.id, s.name, left(e.product_name,120), e.occurred_at
    from public.store_analytics_events e
    join visible_stores s on s.id=e.store_id
    where e.occurred_at > snapshot_time - interval '3 minutes' and e.occurred_at <= snapshot_time
  ), bounded as (
    select * from recent order by occurred_at desc, id limit 200
  )
  select jsonb_build_object(
    'server_time',snapshot_time,'window_seconds',180,
    'stores',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'name',s.name) order by s.name,s.id) from visible_stores s),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(jsonb_build_object(
      'id',left(encode(extensions.hmac(b.scope || ':' || b.id::text,capability,'sha256'),'hex'),32),
      'session',left(encode(extensions.hmac(b.scope || ':' || b.session_id::text || ':' || (snapshot_time at time zone 'Europe/Tallinn')::date::text,capability,'sha256'),'hex'),32),
      'scope',case when b.scope='directory' then 'directory' else 'store' end,
      'action',b.action,'store_id',b.store_id,'store',b.store,'product',b.product,'at',b.occurred_at
    ) order by b.occurred_at,b.id) from bounded b),'[]'::jsonb)
  ) into output;
  return output;
end;
$$;
revoke all on function public.mall_display_snapshot(text) from public;
grant execute on function public.mall_display_snapshot(text) to anon, authenticated, service_role;
comment on function public.mall_display_snapshot(text) is 'Token-gated physical display: last 180 seconds, <=200 anonymous events, public shop/product labels only. No raw session IDs, identity, checkout or order data.';
notify pgrst, 'reload schema';
