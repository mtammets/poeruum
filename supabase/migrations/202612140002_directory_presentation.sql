-- Presentation is independent of seasonal campaigns. Installing the feature
-- retains the existing public view until an administrator explicitly enables it.
create table public.directory_presentation_settings (
  id boolean primary key default true check (id),
  view text not null default 'standard' check (view in ('standard', '3d')),
  revision integer not null default 0 check (revision >= 0),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id) on delete set null
);
alter table public.directory_presentation_settings enable row level security;
revoke all on public.directory_presentation_settings from public, anon, authenticated;
insert into public.directory_presentation_settings (id) values (true);

create function public.get_directory_presentation()
returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('view', view, 'revision', revision)
  from public.directory_presentation_settings where id;
$$;
revoke all on function public.get_directory_presentation() from public;
grant execute on function public.get_directory_presentation() to anon, authenticated;

create function public.admin_set_directory_presentation(next_view text, expected_revision integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare current_revision integer;
begin
  if auth.uid() is null or not public.is_admin() then
    raise exception 'Admin access required' using errcode = '42501';
  end if;
  if next_view is null or next_view not in ('standard', '3d') then
    raise exception 'Invalid directory view' using errcode = '22023';
  end if;
  select revision into current_revision from public.directory_presentation_settings where id for update;
  if current_revision is null or expected_revision is distinct from current_revision then
    raise exception 'Directory view changed; reload before saving' using errcode = '40001';
  end if;
  update public.directory_presentation_settings set view = next_view, revision = current_revision + 1,
    updated_at = clock_timestamp(), updated_by = auth.uid() where id;
  return public.get_directory_presentation();
end;
$$;
revoke all on function public.admin_set_directory_presentation(text, integer) from public, anon;
grant execute on function public.admin_set_directory_presentation(text, integer) to authenticated;
notify pgrst, 'reload schema';
