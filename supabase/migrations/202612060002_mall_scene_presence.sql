-- Ephemeral visible-page presence for the physical display. No account IDs,
-- cookies, IPs, typed text, prices or orders. Existing analytics stay unchanged.
create table public.mall_visit_presence (
  session_id uuid primary key,
  store_id uuid references public.stores(id) on delete cascade,
  product_id text,
  arrived_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  event_id uuid not null default gen_random_uuid()
);
create index mall_visit_presence_seen_idx on public.mall_visit_presence(last_seen);
alter table public.mall_visit_presence enable row level security;
revoke all on public.mall_visit_presence from public,anon,authenticated;

create function public.record_mall_presence(origin_hostname text,visit_id uuid,target_store uuid,target_product text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if visit_id is null or char_length(coalesce(target_product,''))>120 then
    raise exception 'Invalid activity' using errcode='22023';
  end if;
  if target_store is null then
    if origin_hostname<>'kaubamaja.poeruum.ee' or target_product is not null then
      raise exception 'Origin not allowed' using errcode='42501';
    end if;
  elsif not exists(select 1 from public.stores s where s.id=target_store and s.is_published and s.owner_id is not null
    and s.slug not in ('test','kaubamaja') and (origin_hostname=s.slug||'.poeruum.ee' or exists(
      select 1 from public.custom_domains d where d.store_id=s.id and d.status='active' and origin_hostname in(d.hostname,d.redirect_hostname)))) then
    raise exception 'Origin not allowed' using errcode='42501';
  end if;
  if target_product is not null and not exists(select 1 from public.products p where p.store_id=target_store and p.id=target_product and p.search_visible) then
    target_product:=null;
  end if;
  insert into public.mall_visit_presence(session_id,store_id,product_id) values(visit_id,target_store,target_product)
  on conflict(session_id) do update set store_id=excluded.store_id,product_id=excluded.product_id,last_seen=now(),
    arrived_at=case when mall_visit_presence.last_seen<now()-interval '30 minutes' then now() else mall_visit_presence.arrived_at end,
    changed_at=case when (mall_visit_presence.store_id,mall_visit_presence.product_id) is distinct from (excluded.store_id,excluded.product_id) then now() else mall_visit_presence.changed_at end,
    event_id=case when (mall_visit_presence.store_id,mall_visit_presence.product_id) is distinct from (excluded.store_id,excluded.product_id) then gen_random_uuid() else mall_visit_presence.event_id end;
end $$;
revoke all on function public.record_mall_presence(text,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.record_mall_presence(text,uuid,uuid,text) to service_role;
select cron.schedule('poeruum-mall-presence-retention','*/5 * * * *',$job$delete from public.mall_visit_presence where last_seen<now()-interval '15 minutes'$job$);

create function public.mall_display_scene(display_token text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare capability text; snapshot_time timestamptz:=statement_timestamp(); output jsonb;
begin
  if display_token is null or length(display_token) not between 32 and 128 then
    raise exception 'Display access denied' using errcode='42501';
  end if;
  select token_hash into capability from public.mall_display_access a
  where a.token_hash=encode(extensions.digest(display_token,'sha256'),'hex') and a.enabled and a.expires_at>snapshot_time;
  if capability is null then raise exception 'Display access denied' using errcode='42501'; end if;

  with catalog as materialized (
    select s.id,s.name,s.slug,s.settings,s.created_at,s.updated_at,s.is_published,
      coalesce(j.step,s.settings->>'onboardingStep','store') as step,
      coalesce(j.last_activity_at,s.updated_at) as activity_at,
      not s.is_published and j.completed_at is null and j.last_activity_at>snapshot_time-interval '90 seconds' as building_active
    from public.stores s left join public.onboarding_journeys j on j.store_id=s.id and j.user_id=s.owner_id
    where s.owner_id is not null and lower(s.slug) not in ('test','kaubamaja')
      and ((s.is_published and (s.settings->'directoryVisible') is distinct from 'false'::jsonb)
        or (not s.is_published and coalesce(s.settings->>'onboardingStep','')<>'complete' and j.completed_at is null))
  ), recent as (
    select e.id,e.session_id,'directory'::text as scope,e.event_name as action,e.store_id,s.name as store,e.product_name as product,e.occurred_at
    from public.directory_analytics_events e left join catalog s on s.id=e.store_id
    where e.occurred_at>snapshot_time-interval '3 minutes' and e.occurred_at<=snapshot_time
      and e.event_name in('page_view','search','store_click','product_click') and(e.store_id is null or s.is_published)
    union all
    select e.id,e.session_id,'store',e.event_name,e.store_id,s.name,e.product_name,e.occurred_at
    from public.store_analytics_events e join catalog s on s.id=e.store_id and s.is_published
    where e.occurred_at>snapshot_time-interval '3 minutes' and e.occurred_at<=snapshot_time
  ), bounded as(select * from recent order by occurred_at desc,id limit 300)
  select jsonb_build_object('server_time',snapshot_time,'window_seconds',180,
    'stores',coalesce((select jsonb_agg(jsonb_build_object(
      'id',s.id,'name',left(s.name,80),'slug',s.slug,'logo',s.settings->>'storeLogo','accent',s.settings->>'storeAccent',
      'status',case when s.is_published then 'open' else 'construction' end,'step',s.step,
      'building_active',coalesce(s.building_active,false),'created_at',s.created_at,'updated_at',s.updated_at,
      'products',coalesce((select jsonb_agg(p) from(select p.id,left(p.name,100) as name,p.image_url as image from public.products p where p.store_id=s.id and p.search_visible order by p.sort_order,p.created_at limit 4)p),'[]'::jsonb)
    ) order by s.is_published desc,s.created_at,s.id) from catalog s),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(jsonb_build_object(
      'id',left(encode(extensions.hmac(b.scope||':'||b.id::text,capability,'sha256'),'hex'),32),
      'session',left(encode(extensions.hmac(b.session_id::text||':'||(snapshot_time at time zone 'Europe/Tallinn')::date::text,capability,'sha256'),'hex'),32),
      'action',b.action,'scope',b.scope,'store_id',b.store_id,'store',left(b.store,80),'product',left(b.product,120),'at',b.occurred_at
    ) order by b.occurred_at,b.id) from bounded b),'[]'::jsonb),
    'visitors',coalesce((select jsonb_agg(jsonb_build_object(
      'id',left(encode(extensions.hmac(v.session_id::text||':'||(snapshot_time at time zone 'Europe/Tallinn')::date::text,capability,'sha256'),'hex'),32),
      'event_id',left(encode(extensions.hmac(v.event_id::text,capability,'sha256'),'hex'),32),
      'entered_at',v.arrived_at,'seen_at',v.last_seen,'activity_at',v.changed_at,'store_id',v.store_id,'product_id',v.product_id
    ) order by v.arrived_at) from public.mall_visit_presence v
      where v.last_seen>snapshot_time-interval '75 seconds' and(v.store_id is null or exists(select 1 from catalog s where s.id=v.store_id and s.is_published))),'[]'::jsonb)
  ) into output;
  return output;
end $$;
revoke all on function public.mall_display_scene(text) from public;
grant execute on function public.mall_display_scene(text) to anon,authenticated,service_role;
notify pgrst,'reload schema';
