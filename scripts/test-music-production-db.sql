do $$
declare p uuid := gen_random_uuid(); a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); r jsonb;
begin
  if has_table_privilege('anon','public.mall_music_admin_state','select')
    or has_table_privilege('authenticated','public.mall_music_admin_state','update')
    or has_function_privilege('authenticated','public.mall_music_claim(uuid,uuid)','execute')
    or has_function_privilege('anon','public.mall_music_save(uuid,uuid,bigint,jsonb,jsonb,jsonb)','execute') then
    raise exception 'Music state is exposed';
  end if;
  if not has_function_privilege('service_role','public.mall_music_claim(uuid,uuid)','execute') then raise exception 'Server role missing'; end if;
  r := public.mall_music_claim(p,a);
  if r->>'revision' <> '0' then raise exception 'Initial revision'; end if;
  if public.mall_music_claim(p,b) is not null then raise exception 'Concurrent claim'; end if;
  perform public.mall_music_save(p,a,0,'{"jobs":[{"id":"test","state":"processing"}],"removed":[{"id":"undo"}]}'::jsonb,'{"pending":true}','{"original":true}');
  begin
    perform public.mall_music_save(p,a,0,'{"jobs":[],"removed":[]}',null,null);
    raise exception 'Stale save accepted';
  exception when serialization_failure then null; end;
  perform public.mall_music_release(p,b);
  if not public.mall_music_renew(p,a) then raise exception 'Foreign release succeeded'; end if;
  update public.mall_music_admin_state set lease_until = now() - interval '1 second' where playlist_id=p;
  if public.mall_music_renew(p,a) then raise exception 'Expired renewal'; end if;
  r := public.mall_music_claim(p,b);
  if r->>'revision' <> '1' or r->'state'->'jobs'->0->>'state' <> 'processing'
    or r->'state'->'removed'->0->>'id' <> 'undo' or r->'journal'->>'pending' <> 'true' then raise exception 'Lost durable state'; end if;
  begin
    perform public.mall_music_save(p,a,1,'{"jobs":[],"removed":[]}',null,null);
    raise exception 'Old worker can save';
  exception when serialization_failure then null; end;
  perform public.mall_music_save(p,b,1,'{"jobs":[],"removed":[]}',null,r->'backup');
  perform public.mall_music_release(p,b);
  if public.mall_music_claim(p,a)->>'revision' <> '2' then raise exception 'Release/reclaim'; end if;
end $$;

set role anon;
do $$ begin
  begin perform * from public.mall_music_admin_state; raise exception 'Anonymous read accepted'; exception when insufficient_privilege then null; end;
  begin perform public.mall_music_claim(gen_random_uuid(),gen_random_uuid()); raise exception 'Anonymous claim accepted'; exception when insufficient_privilege then null; end;
end $$;
reset role;
