-- Aggregate radio telemetry. No visitor IDs, playback credentials or IP addresses.
create table public.mall_radio_settings (
  scope text primary key check (scope in ('production','development')),
  budget_usd numeric(10,2) not null default 20 check (budget_usd > 0 and budget_usd <= 100000),
  included_gb numeric(12,3) not null default 0 check (included_gb >= 0),
  rate_usd_gb numeric(8,4) not null default 0.15 check (rate_usd_gb >= 0),
  alerts_enabled boolean not null default true,
  radio_enabled boolean not null default true,
  revision bigint not null default 1
);
insert into public.mall_radio_settings(scope,alerts_enabled) values ('production',true),('development',false);
create table public.mall_radio_usage_keys (
  key_hash text primary key check (length(key_hash)=64),
  scope text not null references public.mall_radio_settings(scope),
  revoked boolean not null default false
);
create table public.mall_radio_usage (
  scope text not null references public.mall_radio_settings(scope),
  boot_id uuid not null,
  minute timestamptz not null,
  counters jsonb not null,
  updated_at timestamptz not null default now(),
  primary key(scope,boot_id,minute)
);
create index mall_radio_usage_period on public.mall_radio_usage(scope,minute);
create table public.mall_radio_alerts (
  id uuid primary key default gen_random_uuid(),
  scope text not null references public.mall_radio_settings(scope),
  period date not null,
  threshold integer not null check (threshold in (50,80,100)),
  cost_usd numeric not null,
  budget_usd numeric not null,
  created_at timestamptz not null default now(),
  unique(scope,period,threshold)
);
alter table public.mall_radio_settings enable row level security;
alter table public.mall_radio_usage_keys enable row level security;
alter table public.mall_radio_usage enable row level security;
alter table public.mall_radio_alerts enable row level security;
revoke all on public.mall_radio_settings,public.mall_radio_usage_keys,public.mall_radio_usage,public.mall_radio_alerts from anon,authenticated;
grant all on public.mall_radio_settings,public.mall_radio_usage_keys,public.mall_radio_usage,public.mall_radio_alerts to service_role;

create function public.record_mall_radio_usage(ingest_key text,samples jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare target text; s jsonb; k text; v jsonb; merged jsonb; cfg public.mall_radio_settings%rowtype;
  month_start timestamptz := date_trunc('month',now() at time zone 'Europe/Tallinn') at time zone 'Europe/Tallinn';
  bytes numeric; cost numeric; level integer;
begin
  if ingest_key is null or length(ingest_key) < 32 or length(ingest_key)>256 then raise insufficient_privilege using message='Invalid telemetry key'; end if;
  select scope into target from public.mall_radio_usage_keys
    where key_hash=encode(extensions.digest(ingest_key,'sha256'),'hex') and not revoked;
  if target is null then raise insufficient_privilege using message='Invalid telemetry key'; end if;
  if samples is null or jsonb_typeof(samples)<>'array' or jsonb_array_length(samples)>120 or octet_length(samples::text)>100000
    then raise exception 'Invalid telemetry batch'; end if;
  -- The settings row serializes each scope's cumulative upserts and threshold decisions.
  select * into cfg from public.mall_radio_settings where scope=target for update;
  for s in select value from jsonb_array_elements(samples) loop
    if s->>'boot_id' is null or s->>'minute' is null or s->'counters' is null or jsonb_typeof(s->'counters') <> 'object' or (s->>'minute')::timestamptz < now()-interval '2 days'
      or (s->>'minute')::timestamptz > now()+interval '2 minutes'
      or (s->>'minute')::timestamptz <> date_trunc('minute',(s->>'minute')::timestamptz)
      then raise exception 'Invalid telemetry sample'; end if;
    merged := '{}'::jsonb;
    for k,v in select key,value from jsonb_each(s->'counters') loop
      if not k=any(array['source_bytes','listener_bytes','state_bytes','source_probes','source_downloads','source_errors',
        'cache_hits','cache_misses','cache_bypass','requests','aborted','errors']) or jsonb_typeof(v)<>'number'
        or v::text::numeric < 0 or v::text::numeric > 100000000000000 or trunc(v::text::numeric)<>v::text::numeric
        then raise exception 'Invalid telemetry counter'; end if;
      merged := merged || jsonb_build_object(k,v);
    end loop;
    insert into public.mall_radio_usage(scope,boot_id,minute,counters) values(target,(s->>'boot_id')::uuid,(s->>'minute')::timestamptz,merged)
    on conflict(scope,boot_id,minute) do update set counters=(
      select jsonb_object_agg(name,greatest(coalesce(public.mall_radio_usage.counters->>name,'0')::numeric,
        coalesce(excluded.counters->>name,'0')::numeric))
      from (select jsonb_object_keys(public.mall_radio_usage.counters||excluded.counters) name) names
    ),updated_at=now();
  end loop;
  if cfg.alerts_enabled then
    select coalesce(sum(coalesce((counters->>'listener_bytes')::numeric,0)+coalesce((counters->>'state_bytes')::numeric,0)),0)
      into bytes from public.mall_radio_usage where scope=target and minute>=month_start;
    cost := greatest(0,bytes/1000000000-cfg.included_gb)*cfg.rate_usd_gb;
    foreach level in array array[50,80,100] loop
      if cost >= cfg.budget_usd*level/100 then
        insert into public.mall_radio_alerts(scope,period,threshold,cost_usd,budget_usd)
        values(target,(month_start at time zone 'Europe/Tallinn')::date,level,cost,cfg.budget_usd) on conflict do nothing;
      end if;
    end loop;
  end if;
  perform public.prune_mall_radio_usage(target);
  return jsonb_build_object('radio_enabled',cfg.radio_enabled);
end;
$$;
revoke all on function public.record_mall_radio_usage(text,jsonb) from public;
grant execute on function public.record_mall_radio_usage(text,jsonb) to anon,authenticated,service_role;

create function public.admin_mall_radio_report(requested_scope text default 'production')
returns jsonb language plpgsql security definer set search_path='' as $$
declare cfg public.mall_radio_settings%rowtype; totals jsonb; days jsonb; alerts jsonb; bytes numeric; cost numeric;
  first_sample timestamptz; projection numeric;
  month_start timestamptz := date_trunc('month',now() at time zone 'Europe/Tallinn') at time zone 'Europe/Tallinn';
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then raise insufficient_privilege; end if;
  select * into strict cfg from public.mall_radio_settings where scope=requested_scope;
  select jsonb_object_agg(key,value) into totals from (
    select e.key,sum(e.value::text::numeric) value from public.mall_radio_usage u cross join lateral jsonb_each(u.counters) e
    where u.scope=requested_scope and u.minute>=month_start group by e.key) t;
  totals := coalesce(totals,'{}'::jsonb);
  bytes := coalesce((totals->>'listener_bytes')::numeric,0)+coalesce((totals->>'state_bytes')::numeric,0);
  cost := greatest(0,bytes/1000000000-cfg.included_gb)*cfg.rate_usd_gb;
  select min(minute) into first_sample from public.mall_radio_usage where scope=requested_scope and minute>=month_start;
  if first_sample < now()-interval '3 days' then
    projection := greatest(0,bytes/1000000000*extract(epoch from ((month_start+interval '1 month')-first_sample))
      /extract(epoch from (now()-first_sample))-cfg.included_gb)*cfg.rate_usd_gb;
  end if;
  select coalesce(jsonb_agg(d order by d.day),'[]'::jsonb) into days from (
    select (minute at time zone 'Europe/Tallinn')::date as day,
      sum(coalesce((counters->>'listener_bytes')::numeric,0)) listener_bytes,
      sum(coalesce((counters->>'source_bytes')::numeric,0)) source_bytes
    from public.mall_radio_usage where scope=requested_scope and minute>=month_start group by 1) d;
  select coalesce(jsonb_agg(a order by a.created_at desc),'[]'::jsonb) into alerts from public.mall_radio_alerts a
    where a.scope=requested_scope and a.period=(month_start at time zone 'Europe/Tallinn')::date;
  return jsonb_build_object('settings',to_jsonb(cfg),'totals',totals,'daily',days,'alerts',alerts,
    'cost_usd',cost,'projected_cost_usd',projection,'period_start',month_start,'first_sample',first_sample,
    'updated_at',(select max(updated_at) from public.mall_radio_usage where scope=requested_scope));
end;
$$;
create function public.admin_save_mall_radio_settings(requested_scope text,budget numeric,included numeric,
  alerts boolean,radio boolean,expected_revision bigint)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  if coalesce(auth.jwt()->'app_metadata'->>'role','') <> 'admin' then raise insufficient_privilege; end if;
  update public.mall_radio_settings set budget_usd=budget,included_gb=included,alerts_enabled=alerts,
    radio_enabled=radio,revision=revision+1 where scope=requested_scope and revision=expected_revision;
  if not found then raise exception 'Settings changed' using errcode='40001'; end if;
  return public.admin_mall_radio_report(requested_scope);
end;
$$;
revoke all on function public.admin_mall_radio_report(text),public.admin_save_mall_radio_settings(text,numeric,numeric,boolean,boolean,bigint) from public,anon;
grant execute on function public.admin_mall_radio_report(text),public.admin_save_mall_radio_settings(text,numeric,numeric,boolean,boolean,bigint) to authenticated;

-- Service-only maintenance, also called at most once daily by the ingest RPC.
alter table public.mall_radio_settings add column last_pruned date;
create function public.prune_mall_radio_usage(target text) returns void
language plpgsql security definer set search_path='' as $$
begin
  update public.mall_radio_settings set last_pruned=current_date
    where scope=target and (last_pruned is null or last_pruned<current_date);
  if found then
    delete from public.mall_radio_usage where scope=target and minute<now()-interval '90 days';
    delete from public.mall_radio_alerts where scope=target and created_at<now()-interval '13 months';
  end if;
end;
$$;
revoke all on function public.prune_mall_radio_usage(text) from public,anon,authenticated;
grant execute on function public.prune_mall_radio_usage(text) to service_role;
