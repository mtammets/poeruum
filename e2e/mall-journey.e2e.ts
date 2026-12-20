import {test, expect} from '@playwright/test'
import {readFileSync} from 'node:fs'
import ts from 'typescript'
const source=readFileSync(new URL('../src/lib/mallJourney.ts',import.meta.url),'utf8')
const module=ts.transpileModule(source.replace('import.meta.env.VITE_SUPABASE_URL',JSON.stringify('https://presence.invalid')),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.ES2022}}).outputText
const directory='https://kaubamaja.poeruum.ee/', shop='https://sample.poeruum.ee/'
test('an intentional shop navigation keeps one anonymous visitor and removes the handoff fragment',async({page})=>{
  const visits:{session_id:string;store_id:string|null;product_id:string|null}[]=[]
  await page.route('https://**/*',async route=>{
    const url=new URL(route.request().url())
    if(url.hostname==='presence.invalid'){const payload=route.request().postDataJSON();if(!payload.leaving)visits.push(payload);await route.fulfill({status:202,headers:{'Access-Control-Allow-Origin':'*'},body:'{}'});return}
    if(!['kaubamaja.poeruum.ee','sample.poeruum.ee'].includes(url.hostname)){await route.abort();return}
    const store=url.hostname==='sample.poeruum.ee'?'a-store':undefined
    await route.fulfill({contentType:'text/html',body:`<div id="store-directory-heading"></div><a href="${store?directory+'#store-directory-heading':shop+'?from=kaubamaja'}">Walk</a><script type="module">${module}\nwindow.presence=startMallPresence(${JSON.stringify(store)});window.visitor=getMallJourneyId();</script>`})
  })
  await page.goto(directory)
  await expect.poll(()=>visits.length).toBe(1)
  const id=visits[0].session_id
  await page.getByRole('link',{name:'Walk'}).click()
  await expect.poll(()=>visits.length).toBe(2)
  expect(visits[1]).toMatchObject({session_id:id,store_id:'a-store',product_id:null})
  expect(new URL(page.url()).hash).toBe('')
  await page.getByRole('link',{name:'Walk'}).click()
  await expect.poll(()=>visits.length).toBe(3)
  expect(visits[2].session_id).toBe(id)
  expect(new URL(page.url()).hash).toBe('#store-directory-heading')
  await page.goBack()
  await expect.poll(()=>visits.length).toBe(4)
  expect(visits[3]).toMatchObject({session_id:id,store_id:'a-store'})
  await page.goBack()
  await expect.poll(()=>visits.length).toBe(5)
  expect(visits[4]).toMatchObject({session_id:id,store_id:null})
  await page.reload()
  await expect.poll(()=>visits.length).toBe(6)
  expect(visits[5].session_id).toBe(id)
})
test('hidden and stopped views do not send presence; product activity has no account data',async({page})=>{
  const visits:Record<string,unknown>[]=[]
  await page.clock.install()
  await page.route('https://**/*',async route=>{
    if(route.request().url().startsWith('https://presence.invalid/')){const payload=route.request().postDataJSON();if(!payload.leaving)visits.push(payload);await route.fulfill({status:202,headers:{'Access-Control-Allow-Origin':'*'},body:'{}'});return}
    await route.fulfill({contentType:'text/html',body:`<script type="module">${module}\nwindow.presence=startMallPresence('a-store');</script>`})
  })
  await page.goto(shop)
  await expect.poll(()=>visits.length).toBe(1)
  await page.evaluate(()=>{const w=window as unknown as {presence:{activity:(id:string)=>void}};w.presence.activity('a-product')})
  await expect.poll(()=>visits.length).toBe(2)
  expect(Object.keys(visits[1]).sort()).toEqual(['leaving','product_id','reading_active','session_id','store_id','view_id','view_started'])
  expect(visits[1].reading_active).toBe(false)
  expect(visits[1].product_id).toBe('a-product')
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'hidden'});document.dispatchEvent(new Event('visibilitychange'))})
  await page.clock.runFor(60_000)
  expect(visits).toHaveLength(2)
  await page.evaluate(()=>{Object.defineProperty(document,'visibilityState',{configurable:true,value:'visible'});document.dispatchEvent(new Event('visibilitychange'))})
  await expect.poll(()=>visits.length).toBe(3)
  await page.evaluate(()=>{(window as unknown as {presence:{stop:()=>void}}).presence.stop()})
  await page.clock.runFor(60_000)
  expect(visits).toHaveLength(3)
})

test('support reuses the current product visitor and closing it restores the same page',async({page})=>{
  const visits:Record<string,unknown>[]=[]
  await page.route('https://**/*',async route=>{
    if(route.request().url().startsWith('https://presence.invalid/')){visits.push(route.request().postDataJSON());await route.fulfill({status:202,headers:{'Access-Control-Allow-Origin':'*'},body:'{}'});return}
    await route.fulfill({contentType:'text/html',body:`<button id="open">Support</button><button id="close">Close</button><script type="module">${module}\nwindow.presence=startMallPresence('a-store');window.presence.activity('a-product');let close;document.querySelector('#open').onclick=()=>{close=startMallSupportPresence()};document.querySelector('#close').onclick=()=>close?.();</script>`})
  })
  await page.goto(shop)
  await expect.poll(()=>visits.at(-1)?.product_id).toBe('a-product')
  const initial=visits.at(-1)!
  await page.getByRole('button',{name:'Support',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.support_active).toBe(true)
  expect(visits.at(-1)).toMatchObject({session_id:initial.session_id,view_id:initial.view_id,store_id:'a-store',product_id:'a-product',leaving:false})
  expect(Object.keys(visits.at(-1)!).sort()).toEqual(['leaving','product_id','reading_active','session_id','store_id','support_active','view_id','view_started'])
  expect(visits.at(-1)?.reading_active).toBe(false)
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.support_active).toBeUndefined()
  expect(visits.at(-1)).toMatchObject({session_id:initial.session_id,view_id:initial.view_id,store_id:'a-store',product_id:'a-product',leaving:false})
  expect(new Set(visits.map(v=>v.session_id)).size).toBe(1)
})

test('a support-only platform visit leaves when the conversation closes and cleanup is idempotent',async({page})=>{
  const visits:Record<string,unknown>[]=[]
  await page.clock.install()
  await page.route('https://**/*',async route=>{
    if(route.request().url().startsWith('https://presence.invalid/')){visits.push(route.request().postDataJSON());await route.fulfill({status:202,headers:{'Access-Control-Allow-Origin':'*'},body:'{}'});return}
    await route.fulfill({contentType:'text/html',body:`<button id="open">Support</button><button id="close">Close</button><script type="module">${module}\nlet close;document.querySelector('#open').onclick=()=>{close=startMallSupportPresence()};document.querySelector('#close').onclick=()=>{close?.();close?.()};</script>`})
  })
  await page.goto('https://poeruum.ee/')
  expect(visits).toHaveLength(0)
  await page.getByRole('button',{name:'Support',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.support_active).toBe(true)
  const first=visits.at(-1)!
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.leaving).toBe(true)
  const count=visits.length
  await page.clock.runFor(60_000)
  expect(visits).toHaveLength(count)
  await page.getByRole('button',{name:'Support',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.support_active).toBe(true)
  expect(visits.at(-1)?.session_id).toBe(first.session_id)
  expect(visits.at(-1)?.view_id).not.toBe(first.view_id)
})

test('an open support conversation keeps the journey when its underlying page reporter stops',async({page})=>{
  const visits:Record<string,unknown>[]=[]
  await page.route('https://**/*',async route=>{
    if(route.request().url().startsWith('https://presence.invalid/')){visits.push(route.request().postDataJSON());await route.fulfill({status:202,headers:{'Access-Control-Allow-Origin':'*'},body:'{}'});return}
    await route.fulfill({contentType:'text/html',body:`<button id="open">Support</button><button id="stop">Change page</button><button id="close">Close</button><script type="module">${module}\nconst presence=startMallPresence();let close;document.querySelector('#open').onclick=()=>{close=startMallSupportPresence()};document.querySelector('#stop').onclick=()=>presence.stop();document.querySelector('#close').onclick=()=>close?.();</script>`})
  })
  await page.goto(directory)
  await expect.poll(()=>visits.length).toBeGreaterThan(0)
  const first=visits[0]
  await page.getByRole('button',{name:'Support',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.support_active).toBe(true)
  await page.getByRole('button',{name:'Change page',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.view_id).not.toBe(first.view_id)
  expect(visits.at(-1)).toMatchObject({session_id:first.session_id,support_active:true,leaving:false})
  await page.getByRole('button',{name:'Close',exact:true}).click()
  await expect.poll(()=>visits.at(-1)?.leaving).toBe(true)
})
