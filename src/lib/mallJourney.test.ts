import {describe,it,expect} from 'vitest'
import {readJourneyFragment} from './mallJourney'
import {createDirectorySession} from './directoryAnalyticsSession'
import {createStoreAnalyticsSession} from './storeAnalyticsSession'
const id='3c1931bc-9ba9-4da6-a967-e5c51bb86da8'
describe('anonymous mall journey',()=>{
  it('accepts only a valid and recent handoff, never unrelated OAuth fragments',()=>{
    expect(readJourneyFragment(`#prvisit=${id}&prtime=10000`,11000)).toBe(id)
    expect(readJourneyFragment(`#prvisit=${id}&prtime=10000`,140000)).toBeNull()
    expect(readJourneyFragment(`#prvisit=${id}&prtime=12000`,11000)).toBeNull()
    expect(readJourneyFragment('#prvisit=broken&prtime=10000',11000)).toBeNull()
    expect(readJourneyFragment('#access_token=secret',11000)).toBeNull()
  })
  it('keeps one visitor across the directory and store without merging event IDs',()=>{
    let serial=0
    const uuid=()=>`event-${++serial}`
    const directory:string[]=[],store:string[]=[],eventIds:string[]=[]
    const first=createDirectorySession({now:()=>1000,uuid,sessionId:()=>id,context:()=>({referrer_host:'',utm_source:'',device_type:'desktop'}),emit:e=>{directory.push(e.session_id);eventIds.push(e.id)}})
    const second=createStoreAnalyticsSession({now:()=>1100,uuid,sessionId:()=>id,source:'Kaubamaja',emit:e=>{store.push(e.session_id);eventIds.push(e.id)}})
    first({event_name:'page_view'});second('cup')
    expect(new Set([...directory,...store])).toEqual(new Set([id]))
    expect(new Set(eventIds).size).toBe(eventIds.length)
  })
})
