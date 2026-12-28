import { chromium, webkit } from '@playwright/test'

// Reuse the opening regression with its local catalogue and building fixtures.
// Block remaining external API writes and audio for this technical/visual check.
for (const engine of [chromium, webkit]) {
  const launch = engine.launch.bind(engine)
  engine.launch = async options => {
    const browser = await launch(options)
    const newContext = browser.newContext.bind(browser)
    browser.newContext = async options => {
      const context = await newContext(options)
      await context.route(url => /\.(?:mp3|wav|m4a|ogg|aac)$/i.test(url.pathname), route => route.abort())
      await context.route(url => url.hostname.endsWith('.supabase.co'), route => route.fulfill({
        status: 200, json: route.request().url().includes('/functions/') ? { accepted: false } : [],
      }))
      await context.routeWebSocket('**/*', socket => socket.close())
      return context
    }
    return browser
  }
}
process.env.MALL_AUDIT_OUTPUT ||= 'output/seo-preservation/mall-opening'
process.env.MALL_OPENING_PROFILES ||= 'desktop,phone'
await import('./check-mall-opening.mjs')
