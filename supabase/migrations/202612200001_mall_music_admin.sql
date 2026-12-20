begin;

-- Server-only queue, undo history and recovery journal. Audio stays in Siirus.
create table public.mall_music_admin_state (
  playlist_id uuid primary key,
  state jsonb not null default '{"jobs":[],"removed":[]}'::jsonb,
  journal jsonb,
  backup jsonb,
  revision bigint not null default 0,
  lease_owner uuid,
  lease_until timestamptz,
  updated_at timestamptz not null default now(),
  constraint music_state_object check (jsonb_typeof(state) = 'object' and state ?& array['jobs','removed']
    and jsonb_typeof(state->'jobs') = 'array' and jsonb_typeof(state->'removed') = 'array')
);
alter table public.mall_music_admin_state enable row level security;
revoke all on public.mall_music_admin_state from public, anon, authenticated;
grant all on public.mall_music_admin_state to service_role;

create function public.mall_music_claim(p_playlist uuid, p_owner uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.mall_music_admin_state;
begin
  if p_playlist is null or p_owner is null then raise exception 'Missing identity'; end if;
  insert into public.mall_music_admin_state(playlist_id) values(p_playlist) on conflict do nothing;
  update public.mall_music_admin_state set lease_owner = p_owner, lease_until = clock_timestamp() + interval '90 seconds'
    where playlist_id = p_playlist and (lease_until is null or lease_until < clock_timestamp() or lease_owner = p_owner)
    returning * into r;
  if not found then return null; end if;
  return jsonb_build_object('state',r.state,'journal',r.journal,'backup',r.backup,'revision',r.revision);
end $$;

create function public.mall_music_renew(p_playlist uuid, p_owner uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  update public.mall_music_admin_state set lease_until = clock_timestamp() + interval '90 seconds'
    where playlist_id = p_playlist and lease_owner = p_owner and lease_until > clock_timestamp();
  return found;
end $$;

create function public.mall_music_save(p_playlist uuid, p_owner uuid, p_revision bigint,
  p_state jsonb, p_journal jsonb, p_backup jsonb) returns bigint
language plpgsql security definer set search_path = '' as $$
declare result bigint;
begin
  update public.mall_music_admin_state set state = p_state, journal = p_journal, backup = p_backup,
    revision = revision + 1, updated_at = clock_timestamp()
    where playlist_id = p_playlist and lease_owner = p_owner and lease_until > clock_timestamp() and revision = p_revision
    returning revision into result;
  if not found then raise exception 'Music writer changed' using errcode = '40001'; end if;
  return result;
end $$;

create function public.mall_music_release(p_playlist uuid, p_owner uuid) returns void
language sql security definer set search_path = '' as $$
  update public.mall_music_admin_state set lease_owner = null, lease_until = null
    where playlist_id = p_playlist and lease_owner = p_owner;
$$;

revoke all on function public.mall_music_claim(uuid,uuid), public.mall_music_renew(uuid,uuid),
  public.mall_music_save(uuid,uuid,bigint,jsonb,jsonb,jsonb), public.mall_music_release(uuid,uuid) from public, anon, authenticated;
grant execute on function public.mall_music_claim(uuid,uuid), public.mall_music_renew(uuid,uuid),
  public.mall_music_save(uuid,uuid,bigint,jsonb,jsonb,jsonb), public.mall_music_release(uuid,uuid) to service_role;

commit;
