import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  createClient: vi.fn(),
  verify: vi.fn(),
  recordOrderEmailEvent: vi.fn(),
  captureEdgeError: vi.fn(),
}))

vi.mock('npm:@supabase/supabase-js@2', () => ({ createClient: mocks.createClient }))
vi.mock('npm:resend@^6.18.0', () => ({
  Resend: class {
    webhooks = { verify: mocks.verify }
  },
}))
vi.mock('../_shared/security.ts', () => ({ captureEdgeError: mocks.captureEdgeError }))
vi.mock('../_shared/order-email-queue.ts', () => ({ recordOrderEmailEvent: mocks.recordOrderEmailEvent }))

let handleRequest: (request: Request) => Promise<Response>
let environment: Record<string, string>
const from = vi.fn()
const receiptInsert = vi.fn()
const deliveryUpsert = vi.fn()
const supportUpdate = vi.fn()

beforeEach(async () => {
  vi.resetAllMocks()
  vi.resetModules()
  environment = {
    RESEND_API_KEY: 'test-api-key',
    RESEND_WEBHOOK_SECRET: 'test-webhook-secret',
    SUPABASE_URL: 'https://example.supabase.co',
    POERUUM_SUPABASE_SECRET_KEY: 'test-secret',
  }
  vi.stubGlobal('Deno', {
    env: { get: (name: string) => environment[name] },
    serve: (handler: typeof handleRequest) => { handleRequest = handler },
  })
  mocks.verify.mockImplementation(({ payload }) => JSON.parse(payload))
  mocks.createClient.mockReturnValue({ from })
  mocks.recordOrderEmailEvent.mockResolvedValue(false)
  receiptInsert.mockResolvedValue({ error: null })
  deliveryUpsert.mockResolvedValue({ error: null })
  supportUpdate.mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) })
  from.mockImplementation((table: string) => {
    if (table === 'resend_webhook_events') return { insert: receiptInsert }
    if (table === 'email_deliveries') return { upsert: deliveryUpsert }
    if (table === 'support_messages') return { update: supportUpdate }
    throw new Error(`Unexpected database access: ${table}`)
  })
  await import('./index.ts')
})

afterEach(() => vi.unstubAllGlobals())

const invoke = (sender: unknown, type = 'email.delivered', data: Record<string, unknown> = {}) => handleRequest(new Request(
  'https://example.supabase.co/functions/v1/resend-webhook',
  {
    method: 'POST',
    headers: { 'svix-id': 'event-id', 'svix-timestamp': '123', 'svix-signature': 'test-signature' },
    body: JSON.stringify({
      type,
      created_at: '2026-09-23T19:00:00Z',
      data: {
        email_id: 'email-id',
        from: sender,
        to: ['user@example.com'],
        subject: 'Test letter',
        ...data,
      },
    }),
  },
))

describe('Resend webhook application isolation', () => {
  it.each([
    ['Poeruum <invite@forms.siirus.ee>', 'email.delivered'],
    ['teavitused@send.poeruum.ee.evil.example', 'email.bounced'],
    [undefined, 'email.sent'],
    ['invalid', 'email.complained'],
    ['other@example.com', 'email.delivery_delayed'],
    ['other@example.com', 'email.suppressed'],
    ['other@example.com', 'email.opened'],
  ])('ignores foreign or malformed %s / %s before every database handler', async (sender, type) => {
    const response = await invoke(sender, type, {
      tags: { email_type: 'order_customer_confirmation', order_id: 'claimed-order-id' },
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, ignored: 'Foreign or invalid sender' })
    expect(mocks.verify).toHaveBeenCalledOnce()
    expect(mocks.createClient).not.toHaveBeenCalled()
    expect(mocks.recordOrderEmailEvent).not.toHaveBeenCalled()
    expect(from).not.toHaveBeenCalled()
    expect(mocks.captureEdgeError).not.toHaveBeenCalled()
  })

  it('keeps authentication emails without tags and persists verified origin', async () => {
    const response = await invoke('Poeruum <TEAVITUSED@SEND.POERUUM.EE>')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true })
    expect(deliveryUpsert).toHaveBeenCalledWith(expect.objectContaining({
      resend_email_id: 'email-id',
      sender_email: 'teavitused@send.poeruum.ee',
      source_application: 'poeruum',
      email_type: null,
      status: 'delivered',
    }), { onConflict: 'resend_email_id' })
  })

  it.each(['RESEND_FROM_EMAIL', 'OUTREACH_FROM_EMAIL', 'SUPPORT_AGENT_FROM_EMAIL'])(
    'uses the exact configured mailbox from %s',
    async (setting) => {
      environment[setting] = 'Poeruumi tugi <abi@poeruum.ee>'
      expect((await invoke('Store display name <ABI@POERUUM.EE>')).status).toBe(200)
      expect(deliveryUpsert).toHaveBeenCalledWith(expect.objectContaining({
        sender_email: 'abi@poeruum.ee',
        source_application: 'poeruum',
      }), expect.anything())
    },
  )

  it('passes accepted order delivery events to the existing order handler', async () => {
    mocks.recordOrderEmailEvent.mockResolvedValue(true)
    expect((await invoke('teavitused@send.poeruum.ee')).status).toBe(200)
    expect(mocks.recordOrderEmailEvent).toHaveBeenCalledOnce()
    expect(receiptInsert).not.toHaveBeenCalled()
    expect(deliveryUpsert).not.toHaveBeenCalled()
  })

  it('preserves incoming support email handling for outside senders', async () => {
    const response = await invoke('customer@example.com', 'email.received')
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ ok: true, ignored: 'Unknown recipient' })
    expect(mocks.createClient).toHaveBeenCalledOnce()
    expect(receiptInsert).toHaveBeenCalledOnce()
    expect(deliveryUpsert).not.toHaveBeenCalled()
  })

  it.each([{ email_type: 'lead_outreach' }, [{ name: 'email_type', value: 'lead_outreach' }]])(
    'acknowledges retired marketing events without recreating history (%j)', async (tags) => {
      const response = await invoke('teavitused@send.poeruum.ee', 'email.delivered', { tags })
      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({ ok: true, ignored: 'Retired outreach message' })
      expect(mocks.createClient).not.toHaveBeenCalled()
      expect(from).not.toHaveBeenCalled()
    },
  )

  it('saves new incoming support mail without any retired contact tables', async () => {
    const conversationId = '30000000-0000-4000-8000-000000000001'
    const insertMessage = vi.fn().mockResolvedValue({ error: null })
    const insertConversation = vi.fn().mockReturnValue({ select: () => ({ single: async () => ({ data: { id: conversationId }, error: null }) }) })
    const limits = { eq: () => limits, gte: async () => ({ count: 0, error: null }) }
    from.mockImplementation((table: string) => {
      if (table === 'resend_webhook_events') return { insert: receiptInsert }
      if (table === 'support_conversations') return { select: () => limits, insert: insertConversation }
      if (table === 'support_messages') return { insert: insertMessage }
      throw new Error(`Unexpected database access: ${table}`)
    })
    const fetchEmail = vi.fn().mockResolvedValue(Response.json({
      from: 'Customer <customer@example.com>', headers: { from: 'Customer <customer@example.com>' },
      subject: 'Palun abi', text: 'Minu poe küsimus.', attachments: [],
    }))
    vi.stubGlobal('fetch', fetchEmail)
    const response = await invoke('customer@example.com', 'email.received', { to: ['info@poeruum.ee'] })
    expect(response.status).toBe(200)
    expect(insertConversation).toHaveBeenCalledWith(expect.objectContaining({ origin: 'email', external_email: 'customer@example.com' }))
    expect(insertMessage).toHaveBeenCalledWith(expect.objectContaining({ conversation_id: conversationId, body: 'Minu poe küsimus.', source: 'email' }))
    expect(fetchEmail).toHaveBeenCalledOnce()
    expect(mocks.captureEdgeError).not.toHaveBeenCalled()
  })
})
