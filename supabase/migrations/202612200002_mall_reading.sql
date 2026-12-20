-- A transient reading state on the existing anonymous journey. The article,
-- zodiac sign, text and account are never stored or sent to the display.
alter table public.mall_visit_presence add column reading_active boolean not null default false;

create function public.record_mall_reading_view(origin_hostname text,visit_id uuid,target_store uuid,target_product text,
  page_id uuid,page_started bigint,leaving boolean default false,support_active boolean default false,reading_active boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare current_view public.mall_visit_presence; clock_ms bigint:=floor(extract(epoch from clock_timestamp())*1000);
begin
  if visit_id is null or page_id is null or page_started is null or page_started<clock_ms-86400000 or page_started>clock_ms+60000
    or leaving is null or support_active is null or reading_active is null then
    raise exception 'Invalid reading view' using errcode='22023';
  end if;
  if reading_active and (origin_hostname is distinct from 'kaubamaja.poeruum.ee' or target_store is not null or target_product is not null) then
    raise exception 'Reading origin not allowed' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(visit_id::text,0));
  select * into current_view from public.mall_visit_presence where session_id=visit_id;
  if current_view.view_started>page_started or (current_view.view_started=page_started and current_view.view_id is distinct from page_id) then return;end if;
  -- A delayed heartbeat must not reopen an already departed document. A
  -- BFCache restoration has a new view_started and can resume normally.
  if not leaving and current_view.view_id=page_id and current_view.view_started=page_started and current_view.left_at is not null then return;end if;
  perform public.record_mall_support_view(origin_hostname,visit_id,target_store,target_product,page_id,page_started,leaving,support_active);
  update public.mall_visit_presence v set reading_active=record_mall_reading_view.reading_active and not record_mall_reading_view.support_active and not leaving,
    changed_at=case when v.reading_active is distinct from (record_mall_reading_view.reading_active and not record_mall_reading_view.support_active and not leaving) then now() else v.changed_at end,
    event_id=case when v.reading_active is distinct from (record_mall_reading_view.reading_active and not record_mall_reading_view.support_active and not leaving) then gen_random_uuid() else v.event_id end
    where v.session_id=visit_id and v.view_id=page_id and v.view_started=page_started;
end $$;
revoke all on function public.record_mall_reading_view(text,uuid,uuid,text,uuid,bigint,boolean,boolean,boolean) from public,anon,authenticated;
grant execute on function public.record_mall_reading_view(text,uuid,uuid,text,uuid,bigint,boolean,boolean,boolean) to service_role;

CREATE OR REPLACE FUNCTION public.mall_display_scene(display_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
      'product_count',(select count(*) from public.products p where p.store_id=s.id and p.search_visible),
      'products',coalesce((select jsonb_agg(p) from(select p.id,left(p.name,100) as name,p.image_url as image from public.products p where p.store_id=s.id and p.search_visible order by p.sort_order,p.created_at limit 80)p),'[]'::jsonb)
    ) order by s.is_published desc,s.created_at,s.id) from catalog s),'[]'::jsonb),
    'events',coalesce((select jsonb_agg(jsonb_build_object(
      'id',left(encode(extensions.hmac(b.scope||':'||b.id::text,capability,'sha256'),'hex'),32),
      'session',left(encode(extensions.hmac(b.session_id::text||':'||(snapshot_time at time zone 'Europe/Tallinn')::date::text,capability,'sha256'),'hex'),32),
      'action',b.action,'scope',b.scope,'store_id',b.store_id,'store',left(b.store,80),'product',left(b.product,120),'at',b.occurred_at
    ) order by b.occurred_at,b.id) from bounded b),'[]'::jsonb),
    'visitors',coalesce((select jsonb_agg(jsonb_build_object(
      'id',left(encode(extensions.hmac(v.session_id::text||':'||(snapshot_time at time zone 'Europe/Tallinn')::date::text,capability,'sha256'),'hex'),32),
      'event_id',left(encode(extensions.hmac(v.event_id::text,capability,'sha256'),'hex'),32),
      -- Reuse the same journey's existing coarse device category. Missing
      -- analytics stays null; viewport categories are not physical tracking.
      'device_type',(select e.device_type from public.directory_analytics_events e
        where e.session_id=v.session_id and e.occurred_at>=v.arrived_at-interval '3 minutes'
          and e.occurred_at<=snapshot_time
        order by e.occurred_at,e.id limit 1),
      'active',v.left_at is null or v.left_at>snapshot_time-interval '8 seconds',
      'entered_at',v.arrived_at,'seen_at',v.last_seen,'activity_at',v.changed_at,'store_id',v.store_id,'product_id',v.product_id,'support_active',v.support_active,'reading_active',v.reading_active and not v.support_active and v.store_id is null and v.left_at is null
    ) order by v.arrived_at) from public.mall_visit_presence v
      where ((v.left_at is null and v.last_seen>snapshot_time-interval '75 seconds') or v.left_at>snapshot_time-interval '3 minutes') and(v.store_id is null or exists(select 1 from catalog s where s.id=v.store_id and s.is_published))),'[]'::jsonb)
  ) into output;
  return output;
end $function$
;
revoke all on function public.mall_display_scene(text) from public;
grant execute on function public.mall_display_scene(text) to anon,authenticated,service_role;
notify pgrst,'reload schema';
