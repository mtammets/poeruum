\set ON_ERROR_STOP on
begin;
-- Apply the migration and this test inside BEGIN/ROLLBACK. No real visits persist.
insert into public.mall_display_access(token_hash,label) values(encode(extensions.digest('test-scene-capability-000000000000000000','sha256'),'hex'),'SCENE TEST');
do $$
declare visit uuid:=gen_random_uuid(); shop uuid; slug text; original_event uuid; original_arrival timestamptz; scene jsonb;
begin
  select s.id,s.slug into shop,slug from public.stores s where s.is_published and s.owner_id is not null and s.slug not in('test','kaubamaja') limit 1;
  perform public.record_mall_presence('kaubamaja.poeruum.ee',visit,null,null);
  select event_id,arrived_at into original_event,original_arrival from public.mall_visit_presence where session_id=visit;
  perform public.record_mall_presence('kaubamaja.poeruum.ee',visit,null,null);
  if(select event_id from public.mall_visit_presence where session_id=visit)<>original_event then raise exception 'Heartbeat invented an event';end if;
  if shop is not null then
    perform public.record_mall_presence(slug||'.poeruum.ee',visit,shop,null);
    if(select count(*) from public.mall_visit_presence where session_id=visit)<>1 then raise exception 'Visitor duplicated';end if;
    if(select arrived_at from public.mall_visit_presence where session_id=visit)<>original_arrival then raise exception 'Journey arrival lost';end if;
    begin perform public.record_mall_presence('unrelated.example',visit,shop,null);raise exception 'Wrong origin accepted';exception when insufficient_privilege then null;end;
  end if;
  scene:=public.mall_display_scene('test-scene-capability-000000000000000000');
  if jsonb_typeof(scene->'stores')<>'array' or jsonb_typeof(scene->'visitors')<>'array' then raise exception 'Invalid scene';end if;
  if exists(select 1 from jsonb_array_elements(scene->'visitors') v where v->>'id' !~ '^[a-f0-9]{32}$' or v ? 'session_id') then raise exception 'Raw visitor ID exposed';end if;
  if exists(select 1 from jsonb_array_elements(scene->'stores') s where s ? 'owner_id' or s ? 'settings') then raise exception 'Private store fields exposed';end if;
end $$;
do $$
declare visit uuid:=gen_random_uuid(); first_page uuid:=gen_random_uuid(); next_page uuid:=gen_random_uuid();
  started bigint:=floor(extract(epoch from clock_timestamp())*1000); scene jsonb;
begin
  perform public.record_mall_view('kaubamaja.poeruum.ee',visit,null,null,first_page,started,false);
  perform public.record_mall_view('kaubamaja.poeruum.ee',visit,null,null,next_page,started+1,false);
  perform public.record_mall_view('kaubamaja.poeruum.ee',visit,null,null,first_page,started,true);
  if(select left_at is not null from public.mall_visit_presence where session_id=visit) then raise exception 'Old page expired new view';end if;
  perform public.record_mall_view('kaubamaja.poeruum.ee',visit,null,null,first_page,started,false);
  if(select view_id from public.mall_visit_presence where session_id=visit)<>next_page then raise exception 'Delayed heartbeat stole view';end if;
  perform public.record_mall_view('kaubamaja.poeruum.ee',visit,null,null,next_page,started+1,true);
  if(select left_at is null from public.mall_visit_presence where session_id=visit) then raise exception 'Departure missing';end if;
  update public.mall_visit_presence set left_at=now()-interval '10 seconds' where session_id=visit;
  scene:=public.mall_display_scene('test-scene-capability-000000000000000000');
  if not exists(select 1 from jsonb_array_elements(scene->'visitors') v where v->>'active'='false') then raise exception 'Departure not in scene';end if;
  if exists(select 1 from jsonb_array_elements(scene->'stores') s where (s->>'product_count')::int<jsonb_array_length(s->'products')) then raise exception 'Wrong catalog count';end if;
end $$;
set local role anon;
do $$begin
  begin perform public.mall_display_scene(repeat('x',43));raise exception 'Wrong display token accepted';exception when insufficient_privilege then null;end;
  begin perform public.record_mall_view('kaubamaja.poeruum.ee',gen_random_uuid(),null,null,gen_random_uuid(),0,false);raise exception 'Anon can write view';exception when insufficient_privilege then null;end;
  begin perform 1 from public.mall_visit_presence;raise exception 'Raw presence accessible';exception when insufficient_privilege then null;end;
  begin perform public.record_mall_presence('kaubamaja.poeruum.ee',gen_random_uuid(),null,null);raise exception 'Anon can write presence directly';exception when insufficient_privilege then null;end;
end $$;
reset role;

rollback;
