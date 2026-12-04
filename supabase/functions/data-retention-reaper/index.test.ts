import { afterEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ createClient: vi.fn(), captureEdgeError: vi.fn() }))
vi.mock('npm:@supabase/supabase-js@2', () => ({ createClient: mocks.createClient }))
vi.mock('../_shared/security.ts', () => ({ captureEdgeError: mocks.captureEdgeError }))
afterEach(() => vi.unstubAllGlobals())

it('continues shared retention and story storage cleanup after outreach retirement', async () => {
  let handler: (request: Request) => Promise<Response>
  const environment: Record<string, string> = {
    ONBOARDING_CRON_SECRET: 'test-cron-secret', SUPABASE_URL: 'https://example.supabase.co', POERUUM_SUPABASE_SECRET_KEY: 'test-key',
  }
  vi.stubGlobal('Deno', { env: { get: (name: string) => environment[name] }, serve: (callback: typeof handler) => { handler = callback } })
  const emptyConversations = { select: () => emptyConversations, eq: () => emptyConversations, lt: () => emptyConversations,
    order: () => emptyConversations, limit: async () => ({ data: [], error: null }) }
  const markComplete = vi.fn().mockReturnValue({ eq: async () => ({ error: null }) })
  const cleanup = { select: () => cleanup, eq: () => cleanup, in: () => cleanup, order: () => cleanup,
    limit: async () => ({ data: [{ id: 'cleanup-id', resource_id: 'story-id', resource_type: 'story_image_prefix' }], error: null }),
    update: markComplete }
  const rpc = vi.fn(async (name: string) => {
    if (name === 'apply_data_retention') return { data: { expired_logs: 2 }, error: null }
    if (name === 'apply_story_interview_retention') return { data: {}, error: null }
    throw new Error(`Unexpected RPC: ${name}`)
  })
  const remove = vi.fn().mockResolvedValue({ error: null })
  const storage = vi.fn((bucket: string) => {
    expect(bucket).toBe('story-interviews')
    return { list: async () => ({ data: [{ id: 'image-id', name: 'image.png' }], error: null }), remove }
  })
  mocks.createClient.mockReturnValue({ rpc, storage: { from: storage }, from: (table: string) => {
    if (table === 'support_conversations') return emptyConversations
    if (table === 'external_resource_cleanup') return cleanup
    throw new Error(`Unexpected table: ${table}`)
  } })
  await import('./index.ts')
  const response = await handler!(new Request('https://example.invalid', { method: 'POST', headers: { Authorization: 'Bearer test-cron-secret' } }))
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ expired_logs: 2, story_image_prefixes: 1, failed_draft_image_prefixes: 0 })
  expect(remove).toHaveBeenCalledWith(['story-id/image.png'])
  expect(markComplete).toHaveBeenCalledWith(expect.objectContaining({ status: 'completed' }))
  expect(rpc.mock.calls.map(([name]) => name)).toEqual(['apply_data_retention', 'apply_story_interview_retention'])
  expect(mocks.captureEdgeError).not.toHaveBeenCalled()
})
