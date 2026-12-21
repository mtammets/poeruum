-- Local, versioned music replaces the Siirus relay. Keep historic usage and
-- upload records, but retire its ingestion capability, controls and alerts.
drop trigger if exists mall_radio_cost_alert on public.mall_radio_alerts;
drop function if exists public.enqueue_mall_radio_cost_push();

update public.mall_radio_settings
set radio_enabled = false, alerts_enabled = false, revision = revision + 1
where radio_enabled or alerts_enabled;
update public.mall_radio_usage_keys set revoked = true where not revoked;
update public.admin_push_subscriptions set radio_costs_enabled = false where radio_costs_enabled;
alter table public.admin_push_subscriptions alter column radio_costs_enabled set default false;
delete from public.admin_push_jobs where kind = 'radio_cost';

revoke execute on function public.record_mall_radio_usage(text,jsonb)
from anon, authenticated;
revoke execute on function public.admin_mall_radio_report(text),
  public.admin_save_mall_radio_settings(text,numeric,numeric,boolean,boolean,bigint)
from authenticated;
