create function public.check_reading(ok boolean,reason text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'Reading check failed: %',reason;end if;end $$;

do $$
declare
  visit uuid:=gen_random_uuid();page uuid:=gen_random_uuid();shop_page uuid:=gen_random_uuid();shop uuid:=gen_random_uuid();
  started bigint:=floor(extract(epoch from clock_timestamp())*1000)-10000;
  row public.mall_visit_presence;scene jsonb;token text:=repeat('test-display-',4);
begin
  perform public.check_reading(not has_function_privilege('anon','public.record_mall_reading_view(text,uuid,uuid,text,uuid,bigint,boolean,boolean,boolean)','execute'),'anonymous RPC denied');
  perform public.check_reading(not has_function_privilege('authenticated','public.record_mall_reading_view(text,uuid,uuid,text,uuid,bigint,boolean,boolean,boolean)','execute'),'authenticated RPC denied');
  perform public.check_reading(has_function_privilege('service_role','public.record_mall_reading_view(text,uuid,uuid,text,uuid,bigint,boolean,boolean,boolean)','execute'),'server RPC allowed');
  insert into public.stores(id,name,slug,is_published,owner_id) values(shop,'Fixture shop','fixture',true,gen_random_uuid());
  insert into public.mall_display_access(token_hash) values(encode(extensions.digest(token,'sha256'),'hex'));
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started,false,false,true);
  select * into row from public.mall_visit_presence where session_id=visit;
  perform public.check_reading(row.reading_active and not row.support_active and row.left_at is null,'reader active');
  scene:=public.mall_display_scene(token);
  perform public.check_reading((scene#>>'{visitors,0,reading_active}')::boolean,'display receives reading flag');
  perform public.check_reading(position(visit::text in scene::text)=0,'display cannot receive raw journey ID');
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started,false,true,true);
  select * into row from public.mall_visit_presence where session_id=visit;
  perform public.check_reading(not row.reading_active and row.support_active,'support takes priority');
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started,false,false,true);
  perform public.record_mall_reading_view('fixture.poeruum.ee',visit,shop,null,shop_page,started+1,false,false,false);
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started,false,false,true);
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started,true,false,false);
  select * into row from public.mall_visit_presence where session_id=visit;
  perform public.check_reading(row.store_id=shop and not row.reading_active and row.left_at is null,'stale reader cannot overwrite selected shop');
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started+2,false,false,true);
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started+2,true,false,true);
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started+2,false,false,true);
  select * into row from public.mall_visit_presence where session_id=visit;
  perform public.check_reading(not row.reading_active and row.left_at is not null,'late heartbeat cannot reopen departed document');
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started+3,false,false,true);
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started+2,true,false,false);
  select * into row from public.mall_visit_presence where session_id=visit;
  perform public.check_reading(row.reading_active and row.left_at is null,'BFCache restoration survives old departure');
  perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started+3,false,false,false);
  select * into row from public.mall_visit_presence where session_id=visit;
  perform public.check_reading(not row.reading_active and row.left_at is null,'closing reader keeps directory visitor');
  begin
    perform public.record_mall_reading_view('fixture.poeruum.ee',visit,shop,null,shop_page,started+4,false,false,true);
    raise exception 'wrong origin was accepted';
  exception when insufficient_privilege then null;end;
  begin
    perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,'article-title',page,started+4,false,false,true);
    raise exception 'article content was accepted';
  exception when insufficient_privilege then null;end;
  begin
    perform public.record_mall_reading_view('kaubamaja.poeruum.ee',visit,null,null,page,started+4,false,false,null);
    raise exception 'null reading state was accepted';
  exception when invalid_parameter_value then null;end;
end $$;
