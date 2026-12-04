import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'

const args = process.argv.slice(2)
const databaseUrl = args.find((argument) => !argument.startsWith('--')) || 'postgresql://postgres:postgres@127.0.0.1:54322/postgres'
if (!['127.0.0.1', 'localhost', '[::1]'].includes(new URL(databaseUrl).hostname)) throw new Error('Removal test requires a local database.')
const readMigration = (name) => readFileSync(new URL(`../supabase/migrations/${name}.sql`, import.meta.url), 'utf8')
const removal = readMigration('202612040001_remove_sales_outreach')
const original = readMigration('202607280005_sales_lead_agent')
const rebuilt = readMigration('202608290002_rebuild_outreach_automation')

// Test the real migration with historical fixtures; every change is rolled back.
// CI starts with the latest schema, so restore the retired schema in the same
// transaction. --after-removal exercises that path against an older local DB.
const sql = String.raw`begin;
select to_regclass('public.sales_leads') is not null as has_leads \gset
${args.includes('--after-removal') ? String.raw`\if :has_leads
${removal}
\endif` : ''}
select to_regclass('public.sales_leads') is null as restore_leads \gset
\if :restore_leads
${original}
${rebuilt}
\endif
create function pg_temp.assert_true(ok boolean, message text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception '%', message; end if; end;
$$;

insert into auth.users(id,aud,role,email,raw_app_meta_data,raw_user_meta_data,created_at,updated_at)
values ('82000000-0000-4000-8000-000000000001','authenticated','authenticated','retirement@example.invalid','{}','{}',now(),now());
insert into public.stores(id,owner_id,name,slug,settings)
values ('82000000-0000-4000-8000-000000000002','82000000-0000-4000-8000-000000000001','Retirement test','retirement-test','{}');
insert into public.orders(id,store_id,order_number,items,customer_name,customer_email,delivery,product_subtotal,total,payment_status,stripe_mode)
values ('82000000-0000-4000-8000-000000000003','82000000-0000-4000-8000-000000000002','PR-RETIRE','[]','Test','retirement@example.invalid','Pickup',10,10,'pending','test');
insert into public.order_email_jobs(id,order_id,kind,stripe_mode,status,resend_email_id,payload)
values ('82000000-0000-4000-8000-000000000004','82000000-0000-4000-8000-000000000003','customer','test','accepted','retirement-order',
'{"from":"Store via Poeruum <teavitused@send.poeruum.ee>","to":["retirement@example.invalid"],"subject":"Order"}');
insert into public.support_conversations(id,user_id,subject)
values ('82000000-0000-4000-8000-000000000005','82000000-0000-4000-8000-000000000001','Retained support');
insert into public.support_messages(id,conversation_id,sender_kind,sender_user_id,body,attachment_path,attachment_name)
values ('82000000-0000-4000-8000-000000000006','82000000-0000-4000-8000-000000000005','user',
'82000000-0000-4000-8000-000000000001','Help please','82000000-0000-4000-8000-000000000001/test.png','test.png');
insert into public.sales_leads(id,company_name,source_url,source_dataset,contact_email,status,resend_email_id)
values ('82000000-0000-4000-8000-000000000007','Sent lead','https://example.invalid','legacy','lead@example.invalid','sent','retirement-lead'),
('82000000-0000-4000-8000-000000000008','Queued lead','https://example.invalid','legacy','queued@example.invalid','queued',null);
insert into public.lead_suppressions(email,reason,lead_id,source)
values ('lead@example.invalid','unsubscribed','82000000-0000-4000-8000-000000000007','unsubscribe_link');
insert into public.lead_events(lead_id,event_type,details)
values ('82000000-0000-4000-8000-000000000007','sent','{}');
insert into public.email_deliveries(resend_email_id,recipient_email,subject,email_type,status,sent_at,status_updated_at,source_application)
values ('retirement-lead','lead@example.invalid','Legacy message',null,'sent',now(),now(),'poeruum'),
('retirement-tagged','lead@example.invalid','Tagged message','lead_outreach','sent',now(),now(),'poeruum'),
('retirement-external','external@example.invalid','Other app','lead_outreach','sent',now(),now(),'external'),
('retirement-unknown','unknown@example.invalid','Unknown origin','lead_outreach','sent',now(),now(),null),
('retirement-support','retirement@example.invalid','Support reply','support_reply','sent',now(),now(),'poeruum');

create temp table retained_counts as select
  (select count(*) from auth.users) as users,
  (select count(*) from public.stores) as stores,
  (select count(*) from public.orders) as orders,
  (select count(*) from public.support_conversations) as conversations,
  (select count(*) from public.support_messages) as messages,
  (select count(*) from public.order_email_jobs) as order_emails;

${removal}

select pg_temp.assert_true(not exists (select 1 from pg_tables where schemaname = 'public'
  and tablename in ('sales_leads','lead_events','lead_suppressions','outreach_settings','outreach_runs','lead_search_runs')), 'Outreach tables remain');
select pg_temp.assert_true(not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace
  and (proname like '%sales_lead%' or proname in ('outreach_overview','unsubscribe_sales_outreach'))), 'Callable outreach functions remain');
select pg_temp.assert_true(not exists (select 1 from public.email_deliveries where resend_email_id in ('retirement-lead','retirement-tagged')), 'Owned outreach history remains');
select pg_temp.assert_true((select count(*) = 3 from public.email_deliveries
  where resend_email_id in ('retirement-external','retirement-unknown','retirement-support')), 'Unrelated email history was deleted');
select pg_temp.assert_true((select
  users = (select count(*) from auth.users) and stores = (select count(*) from public.stores)
  and orders = (select count(*) from public.orders) and conversations = (select count(*) from public.support_conversations)
  and messages = (select count(*) from public.support_messages) and order_emails = (select count(*) from public.order_email_jobs)
  from retained_counts), 'Shared application data was deleted');

-- Exercise the shared trigger after its former lookup table has disappeared.
insert into public.email_deliveries(resend_email_id,recipient_email,subject,status,sent_at,status_updated_at)
values ('retirement-order','retirement@example.invalid','Order','delivered',now(),now()),
('retirement-unmatched','unmatched@example.invalid','Unmatched','sent',now(),now());
select pg_temp.assert_true((select source_application = 'poeruum' and sender_email = 'teavitused@send.poeruum.ee'
  from public.email_deliveries where resend_email_id = 'retirement-order'), 'Order email attribution broke');
select pg_temp.assert_true((select source_application is null from public.email_deliveries
  where resend_email_id = 'retirement-unmatched'), 'Unknown email was trusted');
update public.email_deliveries set status = 'delivered' where resend_email_id = 'retirement-external';
select pg_temp.assert_true((select source_application = 'external' from public.email_deliveries
  where resend_email_id = 'retirement-external'), 'Foreign email ownership changed');
select pg_temp.assert_true(public.cleanup_unconfirmed_accounts(true) ->> 'dry_run' = 'true', 'Account cleanup broke');
select pg_temp.assert_true(not has_function_privilege('authenticated','public.cleanup_unconfirmed_accounts(boolean)','execute'), 'Account cleanup became public');
select pg_temp.assert_true(not has_function_privilege('authenticated','public.attribute_local_email_delivery()','execute'), 'Attribution trigger became public');
set local request.jwt.claims = '{"role":"authenticated","app_metadata":{"role":"admin"}}';
set local role authenticated;
select pg_temp.assert_true(exists (select 1 from public.admin_latest_email_deliveries()
  where user_id = '82000000-0000-4000-8000-000000000001'), 'Admin communication history broke');
reset role;
rollback;`

const result = spawnSync(process.env.PSQL_BINARY || 'psql', [databaseUrl, '-X', '-q', '-v', 'ON_ERROR_STOP=1'], { input: sql, encoding: 'utf8' })
if (result.error) throw result.error
if (result.status !== 0) throw new Error(result.stderr || 'Outreach removal test failed.')
console.log('Outreach removal, shared data preservation, order email attribution and account cleanup passed; all changes rolled back.')
