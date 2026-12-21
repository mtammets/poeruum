create schema extensions;
create extension pgcrypto schema extensions;
create schema auth;
create table auth.users(id uuid primary key, raw_app_meta_data jsonb);
create function auth.jwt() returns jsonb language sql stable as $f$ select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb $f$;
grant usage on schema auth to anon,authenticated,service_role;
create table public.admin_push_subscriptions(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users,
endpoint text,p256dh text,auth text,visits_enabled boolean default true,directory_visits_enabled boolean default true,
accounts_enabled boolean default true,support_enabled boolean default true,revenue_enabled boolean default true);
create table public.admin_push_jobs(id uuid primary key default gen_random_uuid(),subscription_id uuid references public.admin_push_subscriptions on delete cascade,
event_id uuid,kind text constraint admin_push_jobs_kind_check check(kind in('visit','directory_visit','account','support','revenue')),
amount_cents integer,currency text,store_name text,created_at timestamptz default now(),attempts int default 0,
available_at timestamptz default now(),lease_token uuid,unique(subscription_id,event_id,kind));
create function public.dispatch_admin_push() returns void language plpgsql as $f$ begin null; end $f$;
create function public.prune_admin_push_preferences() returns trigger language plpgsql as $f$ begin return null; end $f$;
create trigger admin_push_preferences_changed after update on public.admin_push_subscriptions for each row execute function public.prune_admin_push_preferences();
