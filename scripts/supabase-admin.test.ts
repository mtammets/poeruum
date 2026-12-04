import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  spawnSync: vi.fn(),
  process: {
    argv: ['node', 'scripts/supabase-admin.mjs', 'deploy'], platform: 'linux',
    env: { VITE_SUPABASE_URL: 'https://test-project.supabase.co', VITE_SUPABASE_PUBLISHABLE_KEY: 'test-public',
      SUPABASE_ACCESS_TOKEN: 'test-access', SUPABASE_PROJECT_REF: 'test-project', SUPABASE_DB_PASSWORD: 'test-password', SUPABASE_SECRET_KEY: 'test-secret' },
    exit: (code: number) => { throw new Error(`exit:${code}`) },
  },
}))
vi.mock('node:child_process', () => ({ spawnSync: mocks.spawnSync }))
vi.mock('node:process', () => ({ default: mocks.process }))
vi.mock('dotenv', () => ({ config: vi.fn() }))

beforeEach(() => {
  vi.resetModules()
  vi.clearAllMocks()
  mocks.process.argv[2] = 'deploy'
  mocks.spawnSync.mockImplementation((_executable, args: string[]) => ({ status: 0,
    stdout: args[0] === 'functions' && args[1] === 'list' ? JSON.stringify([{ slug: 'lead-outreach' }, { slug: 'support-actions' }]) : '',
  }))
})

const commands = () => mocks.spawnSync.mock.calls.map(([, args]) => (args as string[]).slice(0, 3).join(' '))

it('stops the retired sender and updates shared handlers before destructive migrations', async () => {
  await expect(import('./supabase-admin.mjs')).rejects.toThrow('exit:0')
  const calls = commands()
  const migration = calls.indexOf('db push --linked')
  expect(migration).toBeGreaterThan(-1)
  for (const command of ['functions delete lead-outreach', 'functions deploy resend-webhook', 'functions deploy data-retention-reaper', 'functions deploy lead-unsubscribe']) {
    expect(calls.indexOf(command)).toBeGreaterThan(-1)
    expect(calls.indexOf(command)).toBeLessThan(migration)
  }
  expect(calls).not.toContain('functions deploy lead-outreach')
  expect(calls).not.toContain('functions delete support-actions')
})

it('does not apply table removal if a shared handler cannot be updated', async () => {
  mocks.spawnSync.mockImplementation((_executable, args: string[]) => ({
    status: args[1] === 'deploy' && args[2] === 'resend-webhook' ? 1 : 0,
    stdout: args[1] === 'list' ? JSON.stringify([{ slug: 'lead-outreach' }]) : '',
  }))
  await expect(import('./supabase-admin.mjs')).rejects.toThrow('exit:1')
  expect(commands()).not.toContain('db push --linked')
})

it('supports fresh projects without the retired sender', async () => {
  mocks.spawnSync.mockReturnValue({ status: 0, stdout: '[]' })
  await expect(import('./supabase-admin.mjs')).rejects.toThrow('exit:0')
  expect(commands()).not.toContain('functions delete lead-outreach')
  expect(commands()).toContain('db push --linked')
})

it('a routine function deployment cannot reinstall the retired sender or delete the database', async () => {
  mocks.process.argv[2] = 'functions'
  await expect(import('./supabase-admin.mjs')).rejects.toThrow('exit:0')
  const calls = commands()
  expect(calls).toContain('functions delete lead-outreach')
  expect(calls).toContain('functions deploy support-actions')
  expect(calls).toContain('functions deploy resend-webhook')
  expect(calls).not.toContain('functions deploy lead-outreach')
  expect(calls).not.toContain('db push --linked')
})
