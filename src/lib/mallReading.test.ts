import {afterEach,beforeEach,describe,expect,it,vi} from 'vitest'
import {observeMallReading} from './mallReading'

vi.mock('./supabase',()=>({supabase:null}))

describe('visible article and horoscope reading',()=>{
  let page: EventTarget & {visibilityState:string}
  let intersect:(visible:boolean)=>void
  let disconnect:ReturnType<typeof vi.fn>
  const content={} as HTMLElement
  beforeEach(()=>{
    vi.useFakeTimers()
    page=Object.assign(new EventTarget(),{visibilityState:'visible'})
    vi.stubGlobal('document',page)
    disconnect=vi.fn()
    vi.stubGlobal('IntersectionObserver',class {
      constructor(callback:IntersectionObserverCallback){intersect=visible=>callback([{target:content,isIntersecting:visible} as unknown as IntersectionObserverEntry],this as unknown as IntersectionObserver)}
      observe(){}
      disconnect=disconnect
    })
  })
  afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals()})
  it('does not count a mounted or briefly scrolled past article as reading',()=>{
    const start=vi.fn(()=>vi.fn()),stop=observeMallReading(content,start)
    vi.advanceTimersByTime(2000);expect(start).not.toHaveBeenCalled()
    intersect(true);vi.advanceTimersByTime(800);intersect(false)
    vi.advanceTimersByTime(2000);expect(start).not.toHaveBeenCalled();stop()
  })
  it('starts once after a visible second and clears when the content leaves the viewport',()=>{
    const finish=vi.fn(),start=vi.fn(()=>finish),stop=observeMallReading(content,start)
    intersect(true);vi.advanceTimersByTime(1000);expect(start).toHaveBeenCalledOnce()
    intersect(true);vi.advanceTimersByTime(3000);expect(start).toHaveBeenCalledOnce()
    intersect(false);expect(finish).toHaveBeenCalledOnce();stop()
  })
  it('clears on a hidden tab and requires visible reading again on return',()=>{
    const finish=vi.fn(),start=vi.fn(()=>finish),stop=observeMallReading(content,start)
    intersect(true);vi.advanceTimersByTime(1000)
    page.visibilityState='hidden';page.dispatchEvent(new Event('visibilitychange'))
    expect(finish).toHaveBeenCalledOnce();vi.advanceTimersByTime(30000);expect(start).toHaveBeenCalledOnce()
    page.visibilityState='visible';page.dispatchEvent(new Event('visibilitychange'))
    vi.advanceTimersByTime(999);expect(start).toHaveBeenCalledOnce()
    vi.advanceTimersByTime(1);expect(start).toHaveBeenCalledTimes(2)
    stop();expect(finish).toHaveBeenCalledTimes(2);expect(disconnect).toHaveBeenCalledOnce()
  })
  it('unmounting before the delay cannot create a later phantom reader',()=>{
    const start=vi.fn(()=>vi.fn()),stop=observeMallReading(content,start)
    intersect(true);stop();vi.advanceTimersByTime(5000);expect(start).not.toHaveBeenCalled()
  })
})

describe('reading presence payload',()=>{
  let page:EventTarget & {visibilityState:string}
  let requests:Record<string,unknown>[]
  beforeEach(()=>{
    vi.resetModules();vi.useFakeTimers();vi.setSystemTime(new Date('2026-12-20T12:00:00Z'))
    page=Object.assign(new EventTarget(),{visibilityState:'visible'});requests=[]
    const location=new URL('https://kaubamaja.poeruum.ee/lood/test')
    const history={state:null as unknown,replaceState(state:unknown){this.state=state}}
    vi.stubGlobal('document',page);vi.stubGlobal('location',location)
    vi.stubGlobal('window',Object.assign(new EventTarget(),{location,history,setInterval}))
    vi.stubEnv('VITE_SUPABASE_URL','https://fixture.supabase.co')
    vi.stubGlobal('fetch',vi.fn(async(_url:string,options:RequestInit)=>{requests.push(JSON.parse(String(options.body)));return new Response(null,{status:204})}))
  })
  afterEach(()=>{vi.useRealTimers();vi.unstubAllGlobals();vi.unstubAllEnvs()})
  it('uses the existing journey and sends only the reading flag, including clearing a hidden tab',async()=>{
    const m=await import('./mallJourney'),presence=m.startMallPresence()
    await vi.advanceTimersByTimeAsync(1)
    const end=m.startMallReadingPresence();await vi.advanceTimersByTimeAsync(1)
    expect(requests.at(-1)?.reading_active).toBe(true)
    expect(new Set(requests.map(r=>r.session_id)).size).toBe(1)
    expect(Object.keys(requests.at(-1)!)).toEqual(['session_id','store_id','product_id','view_id','view_started','leaving','reading_active'])
    page.visibilityState='hidden';page.dispatchEvent(new Event('visibilitychange'));await vi.advanceTimersByTimeAsync(1)
    expect(requests.at(-1)?.reading_active).toBe(false)
    const count=requests.length;await vi.advanceTimersByTimeAsync(60000);expect(requests).toHaveLength(count)
    end();presence.stop()
  })
  it('standalone article fallback hands off to the main reporter and support takes priority',async()=>{
    const m=await import('./mallJourney'),end=m.startMallReadingPresence()
    await vi.advanceTimersByTimeAsync(1)
    const first=requests[0],presence=m.startMallPresence()
    await vi.advanceTimersByTimeAsync(1)
    expect(requests.at(-1)?.session_id).toBe(first.session_id)
    expect(requests.at(-1)?.view_id).not.toBe(first.view_id)
    expect(Number(requests.at(-1)?.view_started)).toBeGreaterThan(Number(first.view_started))
    const endSupport=m.startMallSupportPresence();await vi.advanceTimersByTimeAsync(1)
    expect(requests.at(-1)?.support_active).toBe(true);expect(requests.at(-1)?.reading_active).toBe(false)
    endSupport();await vi.advanceTimersByTimeAsync(1);expect(requests.at(-1)?.reading_active).toBe(true)
    end();end();await vi.advanceTimersByTimeAsync(1);expect(requests.at(-1)?.reading_active).toBe(false)
    presence.stop()
  })
})
