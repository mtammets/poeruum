\set ON_ERROR_STOP on
begin;
insert into public.mall_display_access(token_hash,label) values(encode(extensions.digest('test-info-capability-0000000000000000000','sha256'),'hex'),'INFO TEST');
do $$
declare visit uuid:=gen_random_uuid(); first_page uuid:=gen_random_uuid(); next_page uuid:=gen_random_uuid();
  started bigint:=floor(extract(epoch from clock_timestamp())*1000); arrival timestamptz; event uuid; scene jsonb; anonymous_id text;
begin
  perform public.record_mall_support_view('kaubamaja.poeruum.ee',visit,null,null,first_page,started,false,false);
  select arrived_at,event_id into arrival,event from public.mall_visit_presence where session_id=visit;
  perform public.record_mall_support_view('kaubamaja.poeruum.ee',visit,null,null,first_page,started,false,true);
  if(select count(*) from public.mall_visit_presence where session_id=visit)<>1 then raise exception 'Support duplicated the visitor';end if;
  if(select arrived_at from public.mall_visit_presence where session_id=visit)<>arrival then raise exception 'Support reset arrival';end if;
  if(select event_id from public.mall_visit_presence where session_id=visit)=event then raise exception 'Support activity was not recorded';end if;
  anonymous_id:=left(encode(extensions.hmac(visit::text||':'||(statement_timestamp() at time zone 'Europe/Tallinn')::date::text,
    encode(extensions.digest('test-info-capability-0000000000000000000','sha256'),'hex'),'sha256'),'hex'),32);
  scene:=public.mall_display_scene('test-info-capability-0000000000000000000');
  if not exists(select 1 from jsonb_array_elements(scene->'visitors') v where v->>'id'=anonymous_id and v->'support_active'='true'::jsonb) then raise exception 'Support missing from display';end if;
  if exists(select 1 from jsonb_array_elements(scene->'visitors') v where v ?| array['user_id','session_id','conversation_id','message','email']) then raise exception 'Private support data exposed';end if;
  perform public.record_mall_support_view('kaubamaja.poeruum.ee',visit,null,null,next_page,started+1,false,true);
  perform public.record_mall_support_view('kaubamaja.poeruum.ee',visit,null,null,first_page,started,false,false);
  perform public.record_mall_support_view('kaubamaja.poeruum.ee',visit,null,null,first_page,started,true,false);
  if not(select support_active and left_at is null and view_id=next_page from public.mall_visit_presence where session_id=visit) then raise exception 'Old page ended current support';end if;
  perform public.record_mall_support_view('kaubamaja.poeruum.ee',visit,null,null,next_page,started+1,false,false);
  if(select support_active from public.mall_visit_presence where session_id=visit) then raise exception 'Support did not clear';end if;
  begin perform public.record_mall_support_view('unrelated.invalid',visit,null,null,next_page,started+1,false,true);raise exception 'Unrelated origin accepted';exception when insufficient_privilege then null;end;
end $$;
do $$
declare visit uuid:=gen_random_uuid(); page uuid:=gen_random_uuid(); started bigint:=floor(extract(epoch from clock_timestamp())*1000);
begin
  begin perform public.record_mall_support_view('poeruum.ee',visit,null,null,page,started,false,false);raise exception 'Unrelated platform browsing accepted';exception when insufficient_privilege then null;end;
  perform public.record_mall_support_view('poeruum.ee',visit,null,null,page,started,false,true);
  if not(select support_active from public.mall_visit_presence where session_id=visit) then raise exception 'Platform support missing';end if;
  perform public.record_mall_support_view('poeruum.ee',visit,null,null,page,started,true,false);
  if not(select left_at is not null and not support_active from public.mall_visit_presence where session_id=visit) then raise exception 'Platform support did not leave';end if;
end $$;
set local role anon;
do $$begin
  begin perform public.record_mall_support_view('kaubamaja.poeruum.ee',gen_random_uuid(),null,null,gen_random_uuid(),0,false,true);raise exception 'Anon can write support directly';exception when insufficient_privilege then null;end;
  begin perform support_active from public.mall_visit_presence;raise exception 'Raw support activity accessible';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
