\set ON_ERROR_STOP on
begin;
insert into public.mall_display_access(token_hash,label) values(encode(extensions.digest('test-device-capability-0000000000000000','sha256'),'hex'),'DEVICE TEST');
do $$
declare visit uuid; other uuid:=gen_random_uuid(); kind text; scene jsonb; person jsonb; token text:='test-device-capability-0000000000000000'; capability text;
begin
  capability:=encode(extensions.digest(token,'sha256'),'hex');
  foreach kind in array array['mobile','tablet','desktop',null] loop
    visit:=gen_random_uuid();
    perform public.record_mall_presence('kaubamaja.poeruum.ee',visit,null,null);
    if kind is not null then
      insert into public.directory_analytics_events(id,session_id,event_name,event_key,device_type,occurred_at)
        values(gen_random_uuid(),visit,'page_view','device-test',kind,statement_timestamp());
      -- A later resize must not replace the first category of this visit.
      insert into public.directory_analytics_events(id,session_id,event_name,event_key,device_type,occurred_at)
        values(gen_random_uuid(),visit,'search','resized','desktop',statement_timestamp()+interval '1 second');
    end if;
    insert into public.directory_analytics_events(id,session_id,event_name,event_key,device_type,occurred_at)
      values(gen_random_uuid(),visit,'search','old','mobile',statement_timestamp()-interval '1 day');
    scene:=public.mall_display_scene(token);
    select v into person from jsonb_array_elements(scene->'visitors') v
      where v->>'id'=left(encode(extensions.hmac(visit::text||':'||(statement_timestamp() at time zone 'Europe/Tallinn')::date::text,capability,'sha256'),'hex'),32);
    if person is null or (person->>'device_type') is distinct from kind then raise exception 'Wrong category for %: %',kind,person->>'device_type';end if;
    if person ? 'session_id' or person ? 'user_agent' or person ? 'user_id' then raise exception 'Private fields exposed';end if;
  end loop;
end $$;
set local role anon;
do $$begin
  begin perform public.mall_display_scene(repeat('bad',15));raise exception 'Invalid token accepted';exception when insufficient_privilege then null;end;
  begin perform 1 from public.directory_analytics_events;raise exception 'Raw analytics accessible';exception when insufficient_privilege then null;end;
end $$;
reset role;
rollback;
