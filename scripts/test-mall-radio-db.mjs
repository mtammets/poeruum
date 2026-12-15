import { readFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
const container = process.env.MALL_TEST_PG_CONTAINER || 'supabase_db_Poeruum'
const database = `mall_radio_test_${process.pid}`
function pg(args, input) {
  const r = spawnSync('docker', ['exec', ...(input ? ['-i'] : []), container, ...args], { input, encoding: 'utf8', maxBuffer: 2e6 })
  if (r.status !== 0) throw Error(r.stderr || r.error || 'Database test failed')
  return r.stdout
}
const read = p => readFileSync(new URL(p, import.meta.url), 'utf8')
pg(['createdb', '-U', 'postgres', '-T', 'template0', database])
try {
  const sql = read('./test-mall-radio-bootstrap.sql') + read('../supabase/migrations/202612150001_mall_radio_usage.sql')
    + read('../supabase/migrations/202612150002_mall_radio_cost_push.sql') + read('./test-mall-radio-db.sql')
  pg(['psql', '-X', '-q', '-U', 'postgres', '-d', database, '-v', 'ON_ERROR_STOP=1'], sql)
  console.log('Isolated PostgreSQL: authorization, cumulative retry, multiple processes, scope separation, $20 thresholds, consent, disable, conflict, retention passed.')
} finally { pg(['dropdb', '-U', 'postgres', database]) }
