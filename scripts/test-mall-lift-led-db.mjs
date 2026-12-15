import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const container=process.env.MALL_TEST_PG_CONTAINER||'supabase_db_Poeruum',database=`lift_led_test_${process.pid}`
function pg(args,input){const r=spawnSync('docker',['exec',...(input?['-i']:[]),container,...args],{input,encoding:'utf8'});if(r.status!==0)throw Error(r.stderr||'PostgreSQL check failed');return r.stdout}
const bootstrap=`create schema auth;create table auth.users(id uuid primary key,raw_app_meta_data jsonb);
create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt()->>'sub')::uuid $$;
create function public.is_admin() returns boolean language sql stable security definer set search_path='' as $$ select coalesce((select auth.jwt()->'app_metadata'->>'role'),'')='admin' $$;
grant usage on schema auth to anon,authenticated;create schema storage;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;grant usage on schema storage to anon,authenticated;grant all on storage.objects to anon,authenticated;`
pg(['createdb','-U','postgres','-T','template0',database])
try{
  const read=p=>readFileSync(new URL(p,import.meta.url),'utf8')
  pg(['psql','-X','-q','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],bootstrap+read('../supabase/migrations/202612150003_mall_lift_led.sql')+read('./test-mall-lift-led.sql'))
  console.log('Lift PostgreSQL checks passed: public fields, admin-only changes/uploads, forged role, stale writes, validation, audit and logo limits.')
}finally{pg(['dropdb','-U','postgres',database])}
