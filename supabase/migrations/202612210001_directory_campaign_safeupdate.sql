-- PostgREST loads safeupdate, which rejects UPDATE without a WHERE clause.
-- Target both supported themes explicitly while retaining the shared revision,
-- single selected theme, preserved schedules and existing admin permissions.
create or replace function public.admin_set_directory_campaign_v2(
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

  lock table public.directory_campaign_settings in share row exclusive mode;
  select revision into current_revision from public.directory_campaign_settings where selected;
  if current_revision is null or expected_revision is distinct from current_revision then
    raise exception 'Campaign changed; reload before saving' using errcode = '40001';
  end if;
  update public.directory_campaign_settings
    set selected = false, mode = 'off', revision = current_revision + 1,
        updated_at = clock_timestamp(), updated_by = auth.uid()
    where id in ('black-friday', 'christmas');
  update public.directory_campaign_settings
    set selected = true, mode = next_mode,
        starts_at = case when next_mode = 'scheduled' then next_starts_at else starts_at end,
        ends_at = case when next_mode = 'scheduled' then next_ends_at else ends_at end
    where id = next_theme;
  return public.get_directory_campaign_v2();
end;
$$;
