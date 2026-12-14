\set ON_ERROR_STOP on
begin;
create function pg_temp.verify(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%', message; end if; end; $$;
insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values ('89000000-0000-4000-8000-000000000002','authenticated','authenticated','mall-admin@example.invalid','{"role":"admin"}','{}',now(),now());

set local role anon;
select pg_temp.verify(public.get_directory_presentation()->>'view' = 'standard', 'Installing feature enabled 3D');
do $$ begin
  begin
    perform public.admin_set_directory_presentation('3d',0);
    raise exception 'Anonymous write accepted';
  exception when insufficient_privilege then null; end;
  begin
    perform * from public.directory_presentation_settings;
    raise exception 'Public audit access accepted';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

set local request.jwt.claims = '{"sub":"89000000-0000-4000-8000-000000000002","app_metadata":{},"user_metadata":{"role":"admin"}}';
set local role authenticated;
do $$ begin
  begin
    perform public.admin_set_directory_presentation('3d',0);
    raise exception 'Merchant forged admin role';
  exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims = '{"sub":"89000000-0000-4000-8000-000000000002","app_metadata":{"role":"admin"}}';
select pg_temp.verify(public.admin_set_directory_presentation('3d',0) = '{"view":"3d","revision":1}'::jsonb, 'Admin could not enable 3D');
do $$ begin
  begin
    perform public.admin_set_directory_presentation('standard',0);
    raise exception 'Stale write accepted';
  exception when sqlstate '40001' then null; end;
  begin
    perform public.admin_set_directory_presentation('unknown',1);
    raise exception 'Unknown view accepted';
  exception when sqlstate '22023' then null; end;
  begin
    perform public.admin_set_directory_presentation(null,1);
    raise exception 'Null view accepted';
  exception when sqlstate '22023' then null; end;
  begin
    update public.directory_presentation_settings set view='standard';
    raise exception 'Direct write bypass accepted';
  exception when insufficient_privilege then null; end;
end $$;
select pg_temp.verify(public.admin_set_directory_presentation('standard',1) = '{"view":"standard","revision":2}'::jsonb, 'Admin could not restore standard');
reset role;
select pg_temp.verify((select updated_by = '89000000-0000-4000-8000-000000000002' from public.directory_presentation_settings), 'Missing admin audit identity');
rollback;
