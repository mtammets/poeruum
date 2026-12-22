import assert from 'node:assert/strict';
import {test} from 'node:test';
import {parseDirectoryBootstrap,directoryBootstrapShowsMall,createDirectoryBootstrapLoader} from '../shared/directory-bootstrap.mjs';

const campaign={theme:'christmas',mode:'off',startsAt:null,endsAt:null,revision:7,serverNow:'2026-12-22T10:00:00.000Z'};
const presentation={view:'3d',revision:4};
const snapshot=()=>({version:1,campaign:{...campaign},presentation:{...presentation}});

test('only validated public settings can choose the server opening',()=>{
  assert.deepEqual(parseDirectoryBootstrap({...snapshot(),private:'discard',campaign:{...campaign,private:'discard'}}),snapshot());
  for(const value of [null,{},[],{...snapshot(),version:2},{...snapshot(),presentation:{view:'unknown',revision:0}},
    {...snapshot(),campaign:{...campaign,serverNow:'bad'}},{...snapshot(),campaign:{...campaign,revision:-1}},
    {...snapshot(),campaign:{...campaign,mode:'scheduled',startsAt:'2026-12-22T11:00:00Z',endsAt:'2026-12-22T10:00:00Z'}}])assert.equal(parseDirectoryBootstrap(value),null);
  assert.equal(directoryBootstrapShowsMall(null),false);
  assert.equal(directoryBootstrapShowsMall(snapshot()),true);
  assert.equal(directoryBootstrapShowsMall({...snapshot(),presentation:{...presentation,view:'standard'}}),false);
  assert.equal(directoryBootstrapShowsMall({...snapshot(),campaign:{...campaign,mode:'on'}}),false);
});

test('scheduled campaigns switch at the exact database-clock boundaries',()=>{
  const c={...campaign,mode:'scheduled',startsAt:'2026-12-22T10:00:00Z',endsAt:'2026-12-22T11:00:00Z'};
  for(const [serverNow,show] of [['2026-12-22T09:59:59.999Z',true],['2026-12-22T10:00:00.000Z',false],['2026-12-22T10:59:59.999Z',false],['2026-12-22T11:00:00.000Z',true]]){
    assert.equal(directoryBootstrapShowsMall({...snapshot(),campaign:{...c,serverNow}}),show);
  }
});

test('concurrent page requests share settings reads and advance the cached server clock',async()=>{
  let time=10000,calls=0;
  const load=createDirectoryBootstrapLoader({url:'https://public.example',key:'test-only',now:()=>time,fetcher:async url=>{
    calls++;return{ok:true,json:async()=>url.endsWith('get_directory_campaign_v2')?campaign:presentation};
  }});
  const results=await Promise.all([load(),load(),load()]);assert.equal(calls,2);results.forEach(value=>assert.deepEqual(value,snapshot()));
  time+=2000;const next=await load();assert.equal(calls,2);assert.equal(next.campaign.serverNow,'2026-12-22T10:00:02.000Z');
  time+=3000;await load();assert.equal(calls,4);
});

test('missing configuration, malformed settings and backend outages fail closed and recover',async()=>{
  assert.equal(await createDirectoryBootstrapLoader({url:'',key:''})(),null);
  let time=10000,failed=true,calls=0;
  const load=createDirectoryBootstrapLoader({url:'https://public.example',key:'test-only',now:()=>time,fetcher:async url=>{
    calls++;if(failed)throw Error('offline');return{ok:true,json:async()=>url.endsWith('get_directory_campaign_v2')?campaign:presentation};
  }});
  assert.equal(await load(),null);assert.equal(await load(),null);assert.equal(calls,2);
  time+=1000;failed=false;assert.deepEqual(await load(),snapshot());
  const invalid=createDirectoryBootstrapLoader({url:'https://public.example',key:'test-only',fetcher:async()=>({ok:true,json:async()=>({})})});
  assert.equal(await invalid(),null);
});
