import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
const container=process.env.MALL_TEST_PG_CONTAINER||'supabase_db_Poeruum',database=`mall_reading_test_${process.pid}`;
const pg=(args,input)=>execFileSync('docker',['exec',...(input?['-i']:[]),container,...args],{input,encoding:'utf8'});
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
pg(['createdb','-U','postgres','-T','template0',database]);
try{
  const fixture=`
    create schema extensions;create extension pgcrypto with schema extensions;
    create schema cron;create function cron.schedule(text,text,text) returns bigint language sql as 'select 1::bigint';
    create table public.stores(id uuid primary key,name text,slug text,settings jsonb default '{}',created_at timestamptz default now(),updated_at timestamptz default now(),is_published boolean,owner_id uuid);
    create table public.products(id text,store_id uuid,name text,image_url text,search_visible boolean,sort_order integer,created_at timestamptz);
    create table public.custom_domains(store_id uuid,status text,hostname text,redirect_hostname text);
    create table public.onboarding_journeys(store_id uuid,user_id uuid,step text,last_activity_at timestamptz,completed_at timestamptz);
    create table public.directory_analytics_events(id uuid,session_id uuid,event_name text,store_id uuid,product_name text,occurred_at timestamptz,device_type text);
    create table public.store_analytics_events(like public.directory_analytics_events);
    create table public.mall_display_access(token_hash text,label text,enabled boolean default true,expires_at timestamptz default now()+interval '1 hour');
  `;
  const migrations=['202612060002_mall_scene_presence','202612060003_mall_gallery_departures','202612140001_mall_support_presence','202612200002_mall_reading'];
  pg(['psql','-X','-q','-U','postgres','-d',database,'-v','ON_ERROR_STOP=1'],fixture+migrations.map(m=>read(`../supabase/migrations/${m}.sql`)).join('\n')+read('./test-mall-reading-db.sql'));
  console.log('Isolated PostgreSQL passed: reading, support priority, shop handoff, stale views, BFCache, departures, origin checks and RPC permissions.');
}finally{pg(['dropdb','-U','postgres',database]);}
