import { readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
const container = process.env.MALL_TEST_PG_CONTAINER || 'supabase_db_Poeruum'
const database = `mall_music_retirement_${process.pid}`
const pg = (args, input) => execFileSync('docker', ['exec', ...(input ? ['-i'] : []), container, ...args], { input, encoding: 'utf8' })
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
pg(['createdb', '-U', 'postgres', '-T', 'template0', database])
try {
  const sql = read('./test-mall-music-retirement-bootstrap.sql')
    + read('../supabase/migrations/202612150001_mall_radio_usage.sql')
    + read('../supabase/migrations/202612150002_mall_radio_cost_push.sql')
    + `insert into mall_radio_usage_keys(key_hash,scope) values(repeat('a',64),'production');
       insert into mall_radio_usage(scope,boot_id,minute,counters) values('production',gen_random_uuid(),now(),'{"listener_bytes":42}');`
    + read('../supabase/migrations/202612210002_retire_siirus_radio.sql')
    + `do $$ begin
      if exists(select 1 from mall_radio_settings where radio_enabled or alerts_enabled) then raise exception 'Old radio still enabled'; end if;
      if exists(select 1 from mall_radio_usage_keys where not revoked) then raise exception 'Ingest key still active'; end if;
      if (select count(*) from mall_radio_usage) <> 1 then raise exception 'Historical usage lost'; end if;
      if exists(select 1 from pg_trigger where tgname='mall_radio_cost_alert') then raise exception 'Cost alert trigger remains'; end if;
      if has_function_privilege('anon','public.record_mall_radio_usage(text,jsonb)','execute')
        or has_function_privilege('authenticated','public.admin_save_mall_radio_settings(text,numeric,numeric,boolean,boolean,bigint)','execute')
        then raise exception 'Retired RPC still exposed'; end if;
    end $$;`
  pg(['psql', '-X', '-q', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1'], sql)
  console.log('Radio retirement passed: keys, alerts and public controls disabled; historical records retained.')
} finally { pg(['dropdb', '-U', 'postgres', database]) }
