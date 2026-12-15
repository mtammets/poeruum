\set ON_ERROR_STOP on
begin;
create function pg_temp.verify(ok boolean,message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%',message; end if; end; $$;
insert into auth.users(id,raw_app_meta_data) values('89100000-0000-4000-8000-000000000001','{"role":"admin"}');
set local role anon;
select pg_temp.verify(public.get_mall_lift_led()->>'mode'='visual','Initial lift visual missing');
select pg_temp.verify(not(public.get_mall_lift_led() ? 'updated_by'),'Private audit identity exposed');
do $$ begin
  begin perform public.admin_set_mall_lift_led(public.get_mall_lift_led(),0); raise exception 'Anonymous change accepted'; exception when insufficient_privilege then null; end;
  begin perform * from public.mall_lift_led_settings; raise exception 'Audit table exposed'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local request.jwt.claims='{"sub":"89100000-0000-4000-8000-000000000001","app_metadata":{},"user_metadata":{"role":"admin"}}';
set local role authenticated;
do $$ begin
  begin perform public.admin_set_mall_lift_led(public.get_mall_lift_led(),0); raise exception 'Forged admin accepted'; exception when insufficient_privilege then null; end;
  begin insert into storage.objects(bucket_id,name) values('mall-lift-branding','merchant.webp'); raise exception 'Merchant logo upload accepted'; exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims='{"sub":"89100000-0000-4000-8000-000000000001","app_metadata":{"role":"admin"}}';
select pg_temp.verify(public.admin_set_mall_lift_led(public.get_mall_lift_led()||'{"mode":"brand","brandName":"Test brand","primary":"#123456"}',0)->>'revision'='1','Admin save failed');
insert into storage.objects(bucket_id,name) values('mall-lift-branding','admin.webp');
do $$ begin
  begin perform public.admin_set_mall_lift_led(public.get_mall_lift_led(),0); raise exception 'Concurrent overwrite accepted'; exception when sqlstate '40001' then null; end;
  begin perform public.admin_set_mall_lift_led(public.get_mall_lift_led()||'{"mode":"unknown"}',1); raise exception 'Unknown mode accepted'; exception when sqlstate '22023' then null; end;
  begin perform public.admin_set_mall_lift_led(public.get_mall_lift_led()||'{"primary":"red"}',1); raise exception 'Unknown color accepted'; exception when sqlstate '22023' then null; end;
  begin perform public.admin_set_mall_lift_led(public.get_mall_lift_led()||'{"logoUrl":"javascript:alert(1)"}',1); raise exception 'Unsafe logo accepted'; exception when sqlstate '22023' then null; end;
  begin update public.mall_lift_led_settings set mode='off'; raise exception 'Direct update accepted'; exception when insufficient_privilege then null; end;
end $$;
select pg_temp.verify(public.admin_set_mall_lift_led(public.get_mall_lift_led()||'{"mode":"off"}',1)->>'mode'='off','Could not disable');
reset role;
select pg_temp.verify((select updated_by='89100000-0000-4000-8000-000000000001' from public.mall_lift_led_settings),'Missing audit identity');
select pg_temp.verify((select file_size_limit=1048576 and not('image/svg+xml'=any(allowed_mime_types)) from storage.buckets where id='mall-lift-branding'),'Logo limits missing');
rollback;
