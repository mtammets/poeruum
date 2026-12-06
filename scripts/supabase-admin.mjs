import { spawnSync } from 'node:child_process'
import path from 'node:path'
import process from 'node:process'
import { config } from 'dotenv'

config({ path: '.env', quiet: true })

const action = process.argv[2] ?? 'check'
const required = [
  'VITE_SUPABASE_URL',
  'VITE_SUPABASE_PUBLISHABLE_KEY',
  'SUPABASE_ACCESS_TOKEN',
  'SUPABASE_PROJECT_REF',
  'SUPABASE_DB_PASSWORD',
]
const missing = required.filter((name) => !process.env[name]?.trim())
const hasAdminKey = Boolean(process.env.SUPABASE_SECRET_KEY?.trim() || process.env.SUPABASE_SERVICE_ROLE_KEY?.trim())

if (missing.length || !hasAdminKey) {
  if (missing.length) console.error(`Puuduvad väärtused: ${missing.join(', ')}`)
  if (!hasAdminKey) console.error('Puudub SUPABASE_SECRET_KEY või SUPABASE_SERVICE_ROLE_KEY.')
  process.exit(1)
}

const expectedUrl = `https://${process.env.SUPABASE_PROJECT_REF}.supabase.co`
if (process.env.VITE_SUPABASE_URL.replace(/\/$/, '') !== expectedUrl) {
  console.error('VITE_SUPABASE_URL ja SUPABASE_PROJECT_REF ei viita samale projektile.')
  process.exit(1)
}

console.log('Kõik vajalikud Supabase’i keskkonnamuutujad on olemas.')
if (action === 'check') process.exit(0)

const executable = path.resolve('node_modules', '.bin', process.platform === 'win32' ? 'supabase.cmd' : 'supabase')
const run = (args) => {
  const result = spawnSync(executable, args, { env: process.env, stdio: 'inherit' })
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status ?? 1)
}

// Removing local source does not remove a deployed Edge Function. Stop the
// retired sender before applying the migration that removes its queue.
const removeRetiredSender = () => {
  const result = spawnSync(executable, ['functions', 'list', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--output', 'json'], {
    env: process.env, encoding: 'utf8',
  })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error(result.stderr || 'Serverifunktsioonide loendi lugemine ebaõnnestus.')
  const functions = JSON.parse(result.stdout)
  if (!Array.isArray(functions)) throw new Error('Serverifunktsioonide loend on tundmatu kujuga.')
  if (functions.some((item) => item.slug === 'lead-outreach' || item.name === 'lead-outreach')) {
    run(['functions', 'delete', 'lead-outreach', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--yes'])
  }
}

run(['link', '--project-ref', process.env.SUPABASE_PROJECT_REF])

if (action === 'link') process.exit(0)
if (action === 'deploy') {
  removeRetiredSender()
  // These shared handlers must stop querying outreach tables before DB removal.
  for (const name of ['resend-webhook', 'data-retention-reaper', 'lead-unsubscribe']) {
    run(['functions', 'deploy', name, '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  }
  run(['db', 'push', '--linked'])
  process.exit(0)
}
if (action === 'functions') {
  removeRetiredSender()
  run(['functions', 'deploy', 'story-interview', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'stripe-payouts', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'order-withdrawal', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'store-seller-details', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'admin-payment-status', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'admin-push', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'admin-push-dispatch', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'delete-account', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'stripe-webhook', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'stripe-connect-webhook', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'stripe-requirement-notifications', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'stripe-connect', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'stripe-store-checkout', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'order-documents', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'platform-invoices', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'order-receipt', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'stripe-reservation-reaper', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'stripe-order-settlements', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'order-emails', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'stripe-billing-checkout', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'stripe-billing-portal', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'stripe-billing-delinquency', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'payment-review', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'stripe-refund-order', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'stripe-billing-cancel', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'custom-domain', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'onboarding-reminders', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'data-retention-reaper', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'report-client-error', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'homepage-analytics', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'directory-analytics', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'store-analytics', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'mall-presence', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'woodpecker-analytics', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'health-check', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'monitor-health', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'support-actions', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'lead-unsubscribe', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'resend-webhook', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'storefront-sitemap', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'homepage-social-image', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'admin-homepage-seo', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'daily-horoscope', '--project-ref', process.env.SUPABASE_PROJECT_REF, '--no-verify-jwt'])
  run(['functions', 'deploy', 'product-description', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  run(['functions', 'deploy', 'admin-campaign-copy', '--project-ref', process.env.SUPABASE_PROJECT_REF])
  process.exit(0)
}

console.error(`Tundmatu tegevus: ${action}`)
process.exit(1)
