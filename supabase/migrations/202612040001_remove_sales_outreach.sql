-- Deploy the updated resend-webhook/data-retention-reaper/lead-unsubscribe
-- handlers and remove the deployed lead-outreach sender before this migration.
-- scripts/supabase-admin.mjs enforces that order for the normal deployment path.
update public.outreach_settings set enabled = false where id;

-- Keep shared delivery attribution and account cleanup independent of the
-- retired queue. Preserve their existing security and eligibility rules.
create or replace function public.attribute_local_email_delivery()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  order_sender text;
  sender_address text;
begin
  -- A verified external sender must never be reclassified by a status update.
  if new.source_application is not null then return new; end if;

  select job.payload ->> 'from' into order_sender
  from public.order_email_jobs job
  where job.resend_email_id = new.resend_email_id;
  if found then
    new.source_application := 'poeruum';
    sender_address := lower(btrim(coalesce(
      substring(order_sender from '<([^<>[:space:]@]+@[^<>[:space:]@]+)>'),
      order_sender
    )));
    if new.sender_email is null and sender_address ~ '^[^<>[:space:]@]+@[^<>[:space:]@]+$' then
      new.sender_email := sender_address;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.attribute_local_email_delivery() from public, anon, authenticated;

create or replace function public.cleanup_unconfirmed_accounts(dry_run boolean default true)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  candidates uuid[];
  removed integer := 0;
begin
  select coalesce(array_agg(candidate.id), '{}'::uuid[]) into candidates from (
    select account.id from auth.users account
    where account.created_at < now() - interval '7 days'
      and (select introduced_at from public.account_hygiene_settings where id) < now() - interval '7 days'
      and account.email is not null and account.email <> ''
      and account.email_confirmed_at is null and account.phone_confirmed_at is null
      and (account.confirmation_sent_at is null or account.confirmation_sent_at < now() - interval '7 days')
      and account.last_sign_in_at is null
      and coalesce(account.phone, '') = '' and coalesce(account.email_change, '') = ''
      and account.banned_until is null and account.deleted_at is null
      and not coalesce(account.is_anonymous, false) and not coalesce(account.is_sso_user, false)
      and coalesce(account.raw_app_meta_data ->> 'role', '') <> 'admin'
      and coalesce(account.raw_app_meta_data ->> 'provider', 'email') = 'email'
      and not exists (select 1 from auth.identities where user_id = account.id and provider <> 'email')
      and not exists (select 1 from auth.sessions where user_id = account.id)
      and not exists (select 1 from public.stores where owner_id = account.id)
      and not exists (select 1 from public.support_conversations where user_id = account.id or lower(external_email) = lower(account.email))
      and not exists (select 1 from public.support_messages where sender_user_id = account.id)
      and not exists (select 1 from public.admin_business_card_drafts where user_id = account.id)
      and not exists (select 1 from storage.objects where owner_id = account.id::text or owner = account.id)
      and not exists (select 1 from public.user_presence_sessions where user_id = account.id)
      and not exists (select 1 from public.onboarding_journeys where user_id = account.id
        and (store_id is not null or completed_at is not null or last_activity_at > created_at + interval '1 second'))
    order by account.created_at
    limit 100
    for update of account skip locked
  ) candidate;
  if not dry_run then
    -- Locks serialize this deletion with Auth confirmation. All eligibility
    -- checks run in this same transaction; no client-side list/delete race.
    delete from auth.users where id = any(candidates);
    get diagnostics removed = row_count;
  end if;
  return jsonb_build_object('dry_run', dry_run, 'eligible', cardinality(candidates), 'deleted', removed);
end;
$$;
revoke all on function public.cleanup_unconfirmed_accounts(boolean) from public, anon, authenticated;
grant execute on function public.cleanup_unconfirmed_accounts(boolean) to service_role;

-- Delete only positively attributed Poeruum marketing delivery history.
-- An email_type label alone must never delete another application's records.
delete from public.email_deliveries delivery
where delivery.source_application = 'poeruum'
  and (
    delivery.email_type = 'lead_outreach'
    or exists (select 1 from public.sales_leads lead where lead.resend_email_id = delivery.resend_email_id)
  );

drop function if exists public.unsubscribe_sales_outreach(uuid);
drop function if exists public.import_sales_lead_batch(uuid, jsonb);
drop function if exists public.claim_next_sales_lead_send();
drop function if exists public.complete_sales_lead_send(uuid, uuid, text, text, text);
drop function if exists public.release_sales_lead_send(uuid, uuid, text);
drop function if exists public.outreach_overview();
drop function if exists public.apply_sales_lead_retention(timestamptz);
drop function if exists public.claim_sales_lead_send(uuid, uuid, integer);

-- Explicit dependency order, deliberately without CASCADE. Any unreviewed
-- external dependency must stop the migration instead of removing shared data.
drop table public.lead_events;
drop table public.lead_suppressions;
drop table public.sales_leads;
drop table public.outreach_runs;
drop table public.outreach_settings;
