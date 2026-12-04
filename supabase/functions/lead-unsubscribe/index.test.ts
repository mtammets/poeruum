import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => vi.unstubAllGlobals())

it('honours old unsubscribe links without database access or retaining the token', async () => {
  let handler: (request: Request) => Response
  const fetch = vi.fn(() => { throw new Error('Unsubscribe must not contact a backend') })
  vi.stubGlobal('fetch', fetch)
  vi.stubGlobal('Deno', { env: { get: (name: string) => name === 'APP_URL' ? 'https://poeruum.ee/' : undefined },
    serve: (callback: typeof handler) => { handler = callback } })
  await import('./index.ts')
  const get = handler!(new Request('https://example.invalid?token=old-token'))
  expect(get.status).toBe(302)
  expect(get.headers.get('Location')).toBe('https://poeruum.ee/loobu')
  const post = handler!(new Request('https://example.invalid?token=old-token', { method: 'POST' }))
  expect(post.status).toBe(200)
  expect(await post.json()).toEqual({ ok: true })
  expect(handler!(new Request('https://example.invalid', { method: 'DELETE' })).status).toBe(405)
  expect(fetch).not.toHaveBeenCalled()
})
