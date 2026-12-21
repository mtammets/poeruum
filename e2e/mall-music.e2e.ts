import { expect, test, type Page } from '@playwright/test'

// Chrome includes the codecs needed to test these AAC recordings on Linux CI.
test.use({ channel: 'chrome' })

async function openPlayer(page: Page) {
  await page.route('**/__mall_music', route => route.fulfill({ contentType: 'text/html', body: `<!doctype html>
    <button>Heli</button><audio></audio><output></output><script type="module">
    import {DirectoryMallMusic} from '/src/lib/directoryMallMusic.ts';
    window.music=new DirectoryMallMusic(document.querySelector('audio'),(enabled,status)=>{
      document.querySelector('output').textContent=status;
      document.querySelector('button').setAttribute('aria-pressed',String(enabled));
    });window.music.setVisible(true);document.querySelector('button').onclick=()=>window.music.toggle();
    </script>` }))
  await page.goto('/__mall_music')
  await page.waitForFunction(() => !!(window as any).music)
}

test('local music starts on a click and loops cached recordings without a radio service', async ({ page }) => {
  const requests: string[] = []
  page.on('request', request => requests.push(request.url()))
  await openPlayer(page)
  expect(requests.some(url => url.includes('/audio/kaubamaja/'))).toBe(false)
  await page.getByRole('button', { name: 'Heli' }).click()
  await expect(page.locator('output')).toHaveText('playing')
  await page.waitForFunction(() => [...(window as any).music.cache.values()].filter((value: any) => value.url).length === 2)
  await page.route('**/audio/kaubamaja/**', route => route.abort('internetdisconnected'))
  for (const index of [1, 0, 1]) {
    await page.evaluate(() => { const audio = document.querySelector('audio')!; audio.currentTime = audio.duration - .2 })
    await page.waitForFunction(next => (window as any).music.index === next && !document.querySelector('audio')!.paused && document.querySelector('audio')!.currentTime > .2, index)
  }
  await page.getByRole('button', { name: 'Heli' }).click()
  await expect(page.locator('output')).toHaveText('off')
  const position = await page.locator('audio').evaluate(audio => audio.currentTime)
  await page.getByRole('button', { name: 'Heli' }).click()
  await page.waitForFunction(time => document.querySelector('audio')!.currentTime > time + .2, position)
  expect(requests.filter(url => /siirus|\/api\/mall\/radio/.test(url))).toEqual([])
})

test('music reports a persistent loading failure and recovers when the connection returns', async ({ page }) => {
  await page.route('**/audio/kaubamaja/**', route => route.fulfill({ status: 503, body: '' }))
  await openPlayer(page)
  await page.getByRole('button', { name: 'Heli' }).click()
  await expect(page.locator('output')).toHaveText('error', { timeout: 20000 })
  expect(await page.locator('audio').evaluate(audio => audio.paused)).toBe(true)
  await page.unroute('**/audio/kaubamaja/**')
  await page.evaluate(() => window.dispatchEvent(new Event('online')))
  await expect(page.locator('output')).toHaveText('playing')
  await page.waitForFunction(() => document.querySelector('audio')!.currentTime > .3)
})
