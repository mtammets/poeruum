
insert into auth.users values ('10000000-0000-4000-8000-000000000001','{"role":"admin"}'),('10000000-0000-4000-8000-000000000002','{}');
insert into public.admin_push_subscriptions(user_id,endpoint) select id,'https://push.invalid/'||id from auth.users;
insert into public.mall_radio_usage_keys values (encode(extensions.digest(repeat('p',40),'sha256'),'hex'),'production',false),(encode(extensions.digest(repeat('d',40),'sha256'),'hex'),'development',false);
set role anon;
do $f$ begin
  begin perform public.record_mall_radio_usage(repeat('x',40),'[]'); raise exception 'Invalid key accepted'; exception when insufficient_privilege then null; end;
  begin perform public.admin_mall_radio_report(); raise exception 'Anonymous report access'; exception when insufficient_privilege then null; end;
  begin perform * from public.mall_radio_usage_keys; raise exception 'Key hashes exposed'; exception when insufficient_privilege then null; end;
end $f$;
select public.record_mall_radio_usage(repeat('p',40),jsonb_build_array(jsonb_build_object('boot_id','20000000-0000-4000-8000-000000000001','minute',date_trunc('minute',now()),'counters',jsonb_build_object('listener_bytes',100000000000))));
select public.record_mall_radio_usage(repeat('p',40),jsonb_build_array(jsonb_build_object('boot_id','20000000-0000-4000-8000-000000000001','minute',date_trunc('minute',now()),'counters',jsonb_build_object('listener_bytes',100000000000))));
reset role;
do $f$ begin
  assert (select count(*)=1 from public.mall_radio_alerts);
  assert (select count(*)=1 from public.admin_push_jobs);
  assert (select (counters->>'listener_bytes')::numeric=100000000000 from public.mall_radio_usage);
end $f$;
select public.record_mall_radio_usage(repeat('p',40),jsonb_build_array(jsonb_build_object('boot_id','20000000-0000-4000-8000-000000000001','minute',date_trunc('minute',now()),'counters',jsonb_build_object('listener_bytes',120000000000))));
select public.record_mall_radio_usage(repeat('p',40),jsonb_build_array(jsonb_build_object('boot_id','20000000-0000-4000-8000-000000000002','minute',date_trunc('minute',now()),'counters',jsonb_build_object('listener_bytes',20000000000))));
select public.record_mall_radio_usage(repeat('d',40),jsonb_build_array(jsonb_build_object('boot_id','20000000-0000-4000-8000-000000000003','minute',date_trunc('minute',now()),'counters',jsonb_build_object('listener_bytes',200000000000))));
do $f$ begin
  assert (select count(*)=3 from public.mall_radio_alerts);
  assert (select count(*)=3 from public.admin_push_jobs);
  assert (select count(*)=1 from public.claim_admin_push_job());
end $f$;
update public.admin_push_subscriptions set radio_costs_enabled=false;
do $f$ begin assert (select count(*)=0 from public.admin_push_jobs); end $f$;
set role authenticated;
set request.jwt.claims='{"app_metadata":{"role":"merchant"}}';
do $f$ begin
  begin perform public.admin_mall_radio_report(); raise exception 'Nonadmin report access'; exception when insufficient_privilege then null; end;
  begin perform public.admin_save_mall_radio_settings('production',1,0,true,false,1); raise exception 'Nonadmin write'; exception when insufficient_privilege then null; end;
end $f$;
set request.jwt.claims='{"app_metadata":{"role":"admin"}}';
do $f$ declare report jsonb; begin
  report:=public.admin_mall_radio_report();
  assert (report->>'cost_usd')::numeric=21;
  assert (report->'settings'->>'budget_usd')::numeric=20;
  assert (report->'settings'->>'radio_enabled')::boolean;
  perform public.admin_save_mall_radio_settings('production',20,0,true,false,1);
  begin perform public.admin_save_mall_radio_settings('production',20,0,true,true,1); raise exception 'Stale settings overwrite'; exception when serialization_failure then null; end;
end $f$;
reset role;
do $f$ begin
  assert not (public.record_mall_radio_usage(repeat('p',40),'[]')->>'radio_enabled')::boolean;
end $f$;
insert into public.mall_radio_usage values ('production',gen_random_uuid(),now()-interval '100 days','{}',now());
update public.mall_radio_settings set last_pruned=null;
select public.prune_mall_radio_usage('production');
do $f$ begin assert not exists(select 1 from public.mall_radio_usage where minute<now()-interval '90 days'); end $f$;
update public.mall_radio_usage_keys set revoked=true where scope='production';
do $f$ begin
  begin perform public.record_mall_radio_usage(repeat('p',40),'[]'); raise exception 'Revoked key accepted'; exception when insufficient_privilege then null; end;
end $f$;
