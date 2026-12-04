// Run the real Edge handler with fixture networking; no production writes or emails.
type Handler = (request: Request) => Promise<Response>
const assert = (condition: unknown, message: string) => { if (!condition) throw new Error(message) }

Deno.test('merchant replies persist private attachments only in the authenticated user’s conversation', async (test) => {
  const originalServe = Deno.serve, originalFetch = globalThis.fetch, originalError = console.error
  const userId = '20000000-0000-4000-8000-000000000001'
  const otherId = '20000000-0000-4000-8000-000000000002'
  const conversationId = '30000000-0000-4000-8000-000000000001'
  const attachmentPath = `${userId}/screenshot.png`
  const env = { SUPABASE_URL: 'https://support-test.example.invalid', POERUUM_SUPABASE_SECRET_KEY: 'test-secret',
    POERUUM_SUPABASE_PUBLISHABLE_KEY: 'test-public', RATE_LIMIT_SALT: 'test-salt' }
  const previous = new Map(Object.keys(env).map((key) => [key, Deno.env.get(key)]))
  let handler: Handler | undefined, role = 'merchant', sessionValid = true, allowed = true
  let owner = userId, lookupFails = false, saveFails = false
  const messages: Record<string, unknown>[] = []
  try {
    Object.entries(env).forEach(([key, value]) => Deno.env.set(key, value))
    Deno.serve = ((callback: Handler) => { handler = callback; return {} }) as typeof Deno.serve
    console.error = () => {}
    globalThis.fetch = (input, init) => {
      const url = new URL(input instanceof Request ? input.url : String(input))
      const json = (body: unknown, status = 200) => Promise.resolve(Response.json(body, { status }))
      if (url.pathname.endsWith('/auth/v1/user')) return sessionValid
        ? json({ id: userId, app_metadata: { role }, aud: 'authenticated' }) : json({ message: 'Expired' }, 401)
      if (url.pathname.endsWith('/consume_rate_limit')) return json([{ allowed, remaining: 1, retry_after_seconds: 60 }])
      if (url.pathname.endsWith('/record_application_error')) return json(null)
      if (url.pathname.endsWith('/support_conversations')) {
        assert(url.searchParams.get('id') === `eq.${conversationId}`, 'Conversation lookup was not scoped')
        return lookupFails ? json({ message: 'Not found' }, 404) : json({ id: conversationId, user_id: owner, status: 'waiting_user' })
      }
      if (url.pathname.endsWith('/support_messages')) {
        assert(init?.method === 'POST', 'Unexpected message mutation')
        if (saveFails) return json({ message: 'Database unavailable' }, 503)
        const message = JSON.parse(String(init?.body))
        assert(message.conversation_id === conversationId && message.sender_user_id === userId && message.sender_kind === 'user', 'Untrusted sender or conversation reached storage')
        messages.push(message)
        return Promise.resolve(new Response(null, { status: 201 }))
      }
      throw new Error(`Unexpected request: ${url.origin}${url.pathname}`)
    }
    await import('../supabase/functions/support-actions/index.ts')
    const call = (body: Record<string, unknown> = {}, authenticated = true) => handler!(new Request('https://edge.example.invalid', {
      method: 'POST', headers: authenticated ? { Authorization: 'Bearer fixture' } : {},
      body: JSON.stringify({ action: 'user_reply', conversation_id: conversationId, body: 'Siin on ekraanipilt.',
        attachment_path: attachmentPath, attachment_name: 'ekraanipilt.png', ...body }),
    }))
    await test.step('anonymous, expired, rate-limited and foreign conversation replies do not write', async () => {
      assert((await call({}, false)).status === 401, 'Anonymous reply allowed')
      sessionValid = false
      assert((await call()).status === 401, 'Expired session allowed')
      sessionValid = true; allowed = false
      assert((await call()).status === 429, 'Rate limit ignored')
      allowed = true; owner = otherId
      assert((await call({ sender_user_id: otherId })).status === 403, 'Foreign conversation accepted')
      owner = userId; role = 'admin'
      assert((await call()).status === 403, 'Admin impersonated merchant')
      role = 'merchant'; lookupFails = true
      assert((await call()).status === 404, 'Missing conversation accepted')
      lookupFails = false
      assert(messages.length === 0, 'Rejected request stored a message')
    })
    await test.step('empty replies and foreign or traversing attachment paths are rejected', async () => {
      assert((await call({ body: ' ' })).status === 400, 'Empty body bypassed the message constraint')
      for (const path of [`${otherId}/private.pdf`, `external/private.pdf`, `${userId}/../${otherId}/private.pdf`,
        `${userId}/./private.pdf`, `${userId}//private.pdf`, `${userId}/..\\private.pdf`, `${userId}/`,
        `${userId}/%2e%2e/${otherId}/private.pdf`, `${userId}/%252e%252e/private.pdf`, `${userId}/.\t./private.pdf`,
        `${userId}/private.pdf?download=1`, `${userId}/private.pdf#fragment`]) {
        assert((await call({ attachment_path: path })).status === 400, `Unsafe path accepted: ${path}`)
      }
      assert(messages.length === 0, 'Invalid request stored a message')
    })
    await test.step('valid replies save the attachment path, display name and authenticated sender', async () => {
      assert((await call({ sender_user_id: otherId, sender_kind: 'admin' })).status === 200, 'Attachment reply failed')
      const message = messages.at(-1)!
      assert(message.attachment_path === attachmentPath && message.attachment_name === 'ekraanipilt.png', 'Attachment metadata was lost')
      assert(message.body === 'Siin on ekraanipilt.', 'Reply body changed')
    })
    await test.step('text-only clients continue to work and cannot leave stale attachment names', async () => {
      assert((await call({ attachment_path: undefined, attachment_name: 'stale.png' })).status === 200, 'Legacy reply failed')
      assert(messages.at(-1)!.attachment_path === null && messages.at(-1)!.attachment_name === null, 'Text reply kept stale metadata')
    })
    await test.step('database failures report failure and permit retry', async () => {
      const before = messages.length
      saveFails = true
      assert((await call()).status === 500 && messages.length === before, 'Save failure claimed success')
      saveFails = false
      assert((await call()).status === 200 && messages.length === before + 1, 'Reply could not be retried')
    })
  } finally {
    Deno.serve = originalServe; globalThis.fetch = originalFetch; console.error = originalError
    for (const [key, value] of previous) { if (value === undefined) Deno.env.delete(key); else Deno.env.set(key, value) }
  }
})
