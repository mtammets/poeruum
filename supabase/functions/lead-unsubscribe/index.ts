// Compatibility for unsubscribe URLs already delivered in old messages.
// Marketing has stopped globally, so no recipient lookup or write is needed.
Deno.serve((request) => {
  if (request.method === 'GET') {
    const appUrl = (Deno.env.get('APP_URL')?.trim() || 'https://poeruum.ee').replace(/\/$/, '')
    return Response.redirect(`${appUrl}/loobu`, 302)
  }
  return Response.json(request.method === 'POST' ? { ok: true } : { error: 'Method not allowed' }, {
    status: request.method === 'POST' ? 200 : 405,
    headers: { 'Cache-Control': 'no-store' },
  })
})
