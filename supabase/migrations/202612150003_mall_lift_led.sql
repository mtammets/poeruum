-- The lift has its own public artwork. Window/ceiling programmes and Siirus
-- settings are deliberately unrelated to this single-row configuration.
create table public.mall_lift_led_settings (
  id boolean primary key default true check(id),
  mode text not null default 'visual' check(mode in ('visual','brand','off')),
  brand_name text not null default 'Poeruum',
  message text not null default 'RUUM ON SINU',
  website text not null default 'POERUUM.EE',
  primary_color text not null default '#265f43',
  accent_color text not null default '#e5f25a',
  logo_url text not null default '',
  revision integer not null default 0 check(revision >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.mall_lift_led_settings enable row level security;
revoke all on public.mall_lift_led_settings from public, anon, authenticated;
insert into public.mall_lift_led_settings(id) values(true);

create function public.get_mall_lift_led()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('version',1,'revision',revision,'mode',mode,
    'brandName',brand_name,'message',message,'website',website,
    'primary',primary_color,'accent',accent_color,'logoUrl',logo_url)
  from public.mall_lift_led_settings where id;
$$;
revoke all on function public.get_mall_lift_led() from public;
grant execute on function public.get_mall_lift_led() to anon, authenticated;

create function public.admin_set_mall_lift_led(settings jsonb, expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_revision integer; field text; max_length integer;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if settings is null or jsonb_typeof(settings) <> 'object'
    or (settings->>'mode') is null or settings->>'mode' not in ('visual','brand','off') then
    raise exception 'Invalid lift mode' using errcode = '22023';
  end if;
  foreach field in array array['brandName','message','website','primary','accent','logoUrl'] loop
    max_length := case field when 'brandName' then 40 when 'logoUrl' then 1000 when 'primary' then 7 when 'accent' then 7 else 60 end;
    if jsonb_typeof(settings->field) is distinct from 'string' or length(settings->>field) > max_length
      or settings->>field ~ '[[:cntrl:]]' then
      raise exception 'Invalid lift artwork field' using errcode = '22023';
    end if;
  end loop;
  if btrim(settings->>'brandName') = '' or btrim(settings->>'message') = ''
    or settings->>'primary' !~ '^#[a-fA-F0-9]{6}$' or settings->>'accent' !~ '^#[a-fA-F0-9]{6}$'
    or (settings->>'logoUrl' <> '' and settings->>'logoUrl' !~ '^https://[^/@[:space:]]+(/[^[:space:]]*)?$') then
    raise exception 'Invalid lift brand' using errcode = '22023';
  end if;
  select revision into current_revision from public.mall_lift_led_settings where id for update;
  if current_revision is null or expected_revision is distinct from current_revision then
    raise exception 'Lift artwork changed; reload before saving' using errcode = '40001';
  end if;
  update public.mall_lift_led_settings set mode=settings->>'mode',brand_name=btrim(settings->>'brandName'),
    message=btrim(settings->>'message'),website=btrim(settings->>'website'),primary_color=settings->>'primary',
    accent_color=settings->>'accent',logo_url=settings->>'logoUrl',revision=current_revision+1,
    updated_at=clock_timestamp(),updated_by=auth.uid() where id;
  return public.get_mall_lift_led();
end;
$$;
revoke all on function public.admin_set_mall_lift_led(jsonb,integer) from public, anon;
grant execute on function public.admin_set_mall_lift_led(jsonb,integer) to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('mall-lift-branding','mall-lift-branding',true,1048576,array['image/png','image/webp','image/jpeg']);
create policy mall_lift_logo_read on storage.objects for select to anon,authenticated
  using(bucket_id='mall-lift-branding');
create policy mall_lift_logo_insert on storage.objects for insert to authenticated
  with check(bucket_id='mall-lift-branding' and (select public.is_admin()));
create policy mall_lift_logo_delete on storage.objects for delete to authenticated
  using(bucket_id='mall-lift-branding' and (select public.is_admin()));
notify pgrst, 'reload schema';
