-- Keep each campaign's dates (also used by woodpecker analytics) independently.
alter table public.directory_campaign_settings drop constraint directory_campaign_settings_id_check;
alter table public.directory_campaign_settings add constraint directory_campaign_settings_id_check
  check (id in ('black-friday', 'christmas'));
alter table public.directory_campaign_settings add column selected boolean not null default false;
update public.directory_campaign_settings set selected = true where id = 'black-friday';
insert into public.directory_campaign_settings (id, revision)
  select 'christmas', revision from public.directory_campaign_settings where id = 'black-friday';
create unique index directory_campaign_one_selected on public.directory_campaign_settings (selected) where selected;

create function public.get_directory_campaign_v2()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('theme', id, 'mode', mode, 'startsAt', starts_at, 'endsAt', ends_at,
    'revision', revision, 'serverNow', statement_timestamp())
  from public.directory_campaign_settings where selected;
$$;
revoke all on function public.get_directory_campaign_v2() from public;
grant execute on function public.get_directory_campaign_v2() to anon, authenticated;

create function public.admin_set_directory_campaign_v2(
  next_theme text, next_mode text, next_starts_at timestamptz, next_ends_at timestamptz, expected_revision integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_revision integer;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if next_theme is null or next_theme not in ('black-friday', 'christmas')
    or next_mode is null or next_mode not in ('off', 'on', 'scheduled')
    or (next_starts_at is not null and not isfinite(next_starts_at))
    or (next_ends_at is not null and not isfinite(next_ends_at))
    or (next_mode = 'scheduled' and (next_starts_at is null or next_ends_at is null or next_ends_at <= next_starts_at)) then
    raise exception 'Invalid campaign theme or schedule' using errcode = '22023';
  end if;

  -- Serialize switches as well as edits. Both rows share a monotonic revision,
  -- including writes from an older admin client using the legacy RPC below.
  lock table public.directory_campaign_settings in share row exclusive mode;
  select revision into current_revision from public.directory_campaign_settings where selected;
  if current_revision is null or expected_revision is distinct from current_revision then
    raise exception 'Campaign changed; reload before saving' using errcode = '40001';
  end if;
  update public.directory_campaign_settings
    set selected = false, mode = 'off', revision = current_revision + 1,
        updated_at = clock_timestamp(), updated_by = auth.uid();
  update public.directory_campaign_settings
    set selected = true, mode = next_mode,
        starts_at = case when next_mode = 'scheduled' then next_starts_at else starts_at end,
        ends_at = case when next_mode = 'scheduled' then next_ends_at else ends_at end
    where id = next_theme;
  return public.get_directory_campaign_v2();
end;
$$;
revoke all on function public.admin_set_directory_campaign_v2(text, text, timestamptz, timestamptz, integer) from public, anon;
grant execute on function public.admin_set_directory_campaign_v2(text, text, timestamptz, timestamptz, integer) to authenticated;

-- Cached pre-Christmas clients must not interpret an active Christmas theme as
-- an active Black Friday promotion. Preserve their existing response contract.
create or replace function public.get_directory_campaign()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('mode', case when selected then mode else 'off' end,
    'startsAt', starts_at, 'endsAt', ends_at, 'revision', revision, 'serverNow', statement_timestamp())
  from public.directory_campaign_settings where id = 'black-friday';
$$;
create or replace function public.admin_set_directory_campaign(
  next_mode text, next_starts_at timestamptz, next_ends_at timestamptz, expected_revision integer
)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  perform public.admin_set_directory_campaign_v2('black-friday', next_mode, next_starts_at, next_ends_at, expected_revision);
  return public.get_directory_campaign();
end;
$$;
